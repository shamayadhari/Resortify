import { POINT_RULES } from "../lib/catalog.js";
import { escapeRegex, pageResult, paging, requireId } from "../lib/http.js";
import { estimate, fairness } from "../lib/pricing.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Listing } from "../models/Listing.js";
import { Offer } from "../models/Offer.js";
import { WasteItem } from "../models/WasteItem.js";
import { addEvent } from "../services/lifecycle.js";
import { award } from "../services/rewards.js";
import { notify } from "../services/notify.js";
import { User } from "../models/User.js";
import { schemas } from "../utils/validation.js";
import { localScrapRate } from "./priceController.js";

const SELLER = { path: "seller", select: "name avatarUrl role partnerVerified address.city" };

/** Resale range for working / repairable items, scrap range for the rest. */
async function referenceRange(l, ageYears = 0) {
  const e = estimate({ category: l.category, condition: l.condition, weightKg: l.weightKg, ageYears, scrapRate: await localScrapRate(l.category, l.city) });
  return l.condition === "not_working" ? e.scrap : e.resale;
}

async function ownListing(req) {
  const l = await Listing.findById(requireId(req.params.id, "listing"));
  if (!l || (String(l.seller) !== String(req.user._id) && req.user.role !== "admin")) throw new HttpError(404, "NOT_FOUND", "That listing doesn't exist.");
  return l;
}

export async function listListings(req, res) {
  const pg = paging(req.query);
  const f = { status: "active" };
  if (req.query.mine === "true") {
    f.seller = req.user._id;
    f.status = { $ne: "withdrawn" };
  }
  if (typeof req.query.category === "string" && req.query.category) f.category = req.query.category;
  if (typeof req.query.condition === "string" && req.query.condition) f.condition = req.query.condition;
  if (typeof req.query.city === "string" && req.query.city) f.city = new RegExp(`^${escapeRegex(req.query.city)}$`, "i");
  if (typeof req.query.q === "string" && req.query.q.trim()) f.title = new RegExp(escapeRegex(req.query.q.trim().slice(0, 60)), "i");
  const min = Number(req.query.minPrice), max = Number(req.query.maxPrice);
  if (Number.isFinite(min) || Number.isFinite(max)) f.price = { ...(Number.isFinite(min) && req.query.minPrice !== "" ? { $gte: min } : {}), ...(Number.isFinite(max) && req.query.maxPrice !== "" ? { $lte: max } : {}) };
  const sort = req.query.sort === "price_asc" ? { price: 1 } : req.query.sort === "price_desc" ? { price: -1 } : { createdAt: -1 };

  const [items, total] = await Promise.all([
    Listing.find(f).sort(sort).skip(pg.skip).limit(pg.limit).populate(SELLER).lean(),
    Listing.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
}

export async function getListing(req, res) {
  const l = await Listing.findById(requireId(req.params.id, "listing")).populate(SELLER).lean();
  if (!l || (l.status === "withdrawn" && String(l.seller._id) !== String(req.user._id))) throw new HttpError(404, "NOT_FOUND", "That listing doesn't exist.");
  const myOffer = await Offer.findOne({ listing: l._id, bidder: req.user._id }).sort({ createdAt: -1 }).lean();
  // Once an offer is accepted the two sides can see how to reach each other, and only then.
  let contact = null;
  if (l.acceptedOffer && ["reserved", "sold"].includes(l.status)) {
    const accepted = await Offer.findById(l.acceptedOffer).lean();
    const me = String(req.user._id);
    const other = String(l.seller._id) === me ? accepted?.bidder : accepted && String(accepted.bidder) === me ? l.seller._id : null;
    if (other) {
      const u = await User.findById(other).select("name phone address.city").lean();
      if (u) contact = { name: u.name, phone: u.phone || "", city: u.address?.city || "", price: accepted.price };
    }
  }
  res.json({ listing: l, myOffer, contact });
}

export async function createListing(req, res) {
  const body = parse(schemas.listing, req.body);
  let item;
  if (body.itemId) {
    item = await WasteItem.findOne({ _id: requireId(body.itemId), owner: req.user._id });
    if (!item) throw new HttpError(404, "NOT_FOUND", "That item doesn't exist.");
    if (item.status !== "reported") throw new HttpError(409, "ITEM_LOCKED", "This item is already in progress, so it can't be listed.");
  }
  const draft = { ...body, city: req.user.address?.city ?? "", pincode: req.user.address?.pincode ?? "" };
  const listing = await Listing.create({ ...draft, itemId: undefined, item: item?._id, seller: req.user._id, reference: await referenceRange(draft, item?.ageYears) });
  if (item) {
    item.listing = listing._id;
    await item.save();
    await addEvent(item._id, { type: "listed", label: "Listed on the marketplace", actor: req.user, status: "listed" });
  }
  res.status(201).json({ listing });
}

export async function updateListing(req, res) {
  const l = await ownListing(req);
  if (l.status !== "active") throw new HttpError(409, "LISTING_LOCKED", "This listing can't be edited any more.");
  const { title, description, price } = parse(schemas.listing.pick({ title: true, description: true, price: true }), req.body);
  Object.assign(l, { title, description, price });
  await l.save();
  res.json({ listing: l });
}

export async function withdrawListing(req, res) {
  const l = await ownListing(req);
  if (l.status === "sold") throw new HttpError(409, "LISTING_LOCKED", "A sold listing can't be withdrawn.");
  l.status = "withdrawn";
  await l.save();
  const pending = await Offer.find({ listing: l._id, status: "pending" }).distinct("bidder");
  await Offer.updateMany({ listing: l._id, status: "pending" }, { status: "rejected" });
  for (const b of pending) await notify(b, { type: "offer", title: `${l.title} was withdrawn`, body: "Your offer was closed.", link: "/marketplace" });
  if (l.item) {
    await WasteItem.updateOne({ _id: l.item }, { $set: { listing: null } });
    await addEvent(l.item, { type: "unlisted", label: "Removed from the marketplace", actor: req.user, status: "reported" });
  }
  res.json({ message: "Listing withdrawn." });
}

export async function makeOffer(req, res) {
  const { price, message } = parse(schemas.offer, req.body);
  const l = await Listing.findById(requireId(req.params.id, "listing"));
  if (!l || l.status !== "active") throw new HttpError(404, "NOT_FOUND", "This listing isn't open for offers.");
  if (String(l.seller) === String(req.user._id)) throw new HttpError(400, "OWN_LISTING", "You can't make an offer on your own listing.");
  if (req.user.role === "admin") throw new HttpError(403, "FORBIDDEN", "Administrators can't trade.");

  const verdict = fairness(price, l.reference);
  const offer = await Offer.findOneAndUpdate(
    { listing: l._id, bidder: req.user._id, status: "pending" },
    { $set: { price, message, fairness: verdict } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  await notify(l.seller, {
    type: "offer", title: `New offer: ₹${price} on ${l.title}`,
    body: { below: "Below the fair range.", fair: "Within the fair range.", above: "Above the fair range.", unknown: "" }[verdict],
    link: `/marketplace/${l._id}`,
  });
  res.status(201).json({ offer });
}

export async function listOffers(req, res) {
  const l = await ownListing(req);
  const offers = await Offer.find({ listing: l._id }).sort({ status: 1, price: -1 }).populate("bidder", "name role partnerVerified avatarUrl address.city").lean();
  res.json({ offers });
}

export async function myOffers(req, res) {
  const offers = await Offer.find({ bidder: req.user._id }).sort({ createdAt: -1 }).limit(50).populate({ path: "listing", select: "title price status category images seller" }).lean();
  // The seller's phone is shared only for an accepted offer.
  for (const o of offers) {
    if (o.status !== "accepted" || !o.listing?.seller) continue;
    const u = await User.findById(o.listing.seller).select("name phone address.city").lean();
    if (u) o.contact = { name: u.name, phone: u.phone || "", city: u.address?.city || "" };
  }
  res.json({ offers });
}

export async function respondOffer(req, res) {
  const { accept } = parse(schemas.respond, req.body);
  const offer = await Offer.findById(requireId(req.params.id, "offer"));
  const l = offer && (await Listing.findById(offer.listing));
  if (!offer || !l || String(l.seller) !== String(req.user._id)) throw new HttpError(404, "NOT_FOUND", "That offer doesn't exist.");
  if (offer.status !== "pending") throw new HttpError(409, "OFFER_CLOSED", "That offer has already been answered.");

  if (!accept) {
    offer.status = "rejected";
    await offer.save();
    await notify(offer.bidder, { type: "offer", title: `Your offer on ${l.title} was declined`, link: `/marketplace/${l._id}` });
    return res.json({ offer });
  }
  if (l.status !== "active") throw new HttpError(409, "LISTING_LOCKED", "This listing already has an accepted offer.");
  offer.status = "accepted";
  await offer.save();
  await Offer.updateMany({ listing: l._id, _id: { $ne: offer._id }, status: "pending" }, { status: "rejected" });
  l.status = "reserved";
  l.acceptedOffer = offer._id;
  await l.save();
  if (l.item) await addEvent(l.item, { type: "offer_accepted", label: "Offer accepted", note: `Agreed price: ₹${offer.price}`, actor: req.user });
  await notify(offer.bidder, { type: "offer", title: `Your offer on ${l.title} was accepted`, body: "Open the listing to see the seller's contact and arrange the handover.", link: `/marketplace/${l._id}` });
  res.json({ offer, listing: l });
}

export async function withdrawOffer(req, res) {
  const offer = await Offer.findOneAndUpdate({ _id: requireId(req.params.id, "offer"), bidder: req.user._id, status: "pending" }, { status: "withdrawn" }, { new: true });
  if (!offer) throw new HttpError(404, "NOT_FOUND", "That offer can't be withdrawn.");
  res.json({ offer });
}

export async function completeSale(req, res) {
  const l = await ownListing(req);
  if (l.status !== "reserved") throw new HttpError(409, "LISTING_LOCKED", "Accept an offer first.");
  l.status = "sold";
  await l.save();
  if (l.acceptedOffer) {
    const o = await Offer.findById(l.acceptedOffer).lean();
    if (o) await notify(o.bidder, { type: "offer", title: `${l.title} is marked as sold to you`, link: `/marketplace/${l._id}` });
  }
  if (l.item) {
    await addEvent(l.item, { type: "sold", label: "Sold", actor: req.user, status: "sold" });
    await award(l.seller, POINT_RULES.item_sold, "Item sold for reuse", `item_sold:${l._id}`);
  }
  res.json({ listing: l });
}
