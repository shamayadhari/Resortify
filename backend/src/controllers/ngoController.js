import { POINT_RULES } from "../lib/catalog.js";
import { escapeRegex, pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Donation } from "../models/Donation.js";
import { NeedRequest } from "../models/NeedRequest.js";
import { User } from "../models/User.js";
import { WasteItem } from "../models/WasteItem.js";
import { addEvent } from "../services/lifecycle.js";
import { notify } from "../services/notify.js";
import { award } from "../services/rewards.js";
import { schemas } from "../utils/validation.js";

export async function createNeed(req, res) {
  const body = parse(schemas.need, req.body);
  const need = await NeedRequest.create({ ...body, ngo: req.user._id, city: req.user.address?.city ?? "" });
  res.status(201).json({ need });
}

export async function listNeeds(req, res) {
  const pg = paging(req.query);
  const f = { status: "open" };
  if (req.query.mine === "true") {
    f.ngo = req.user._id;
    delete f.status;
  }
  if (typeof req.query.city === "string" && req.query.city) f.city = new RegExp(`^${escapeRegex(req.query.city)}$`, "i");
  if (typeof req.query.category === "string" && req.query.category) f.categories = req.query.category;
  const [items, total] = await Promise.all([
    NeedRequest.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate("ngo", "name avatarUrl partnerVerified").lean(),
    NeedRequest.countDocuments(f),
  ]);
  // Needs from NGOs that were never verified are not shown to the public.
  res.json(pageResult(req.query.mine === "true" ? items : items.filter((n) => n.ngo?.partnerVerified), total, pg));
}

export async function closeNeed(req, res) {
  const need = await NeedRequest.findOneAndUpdate({ _id: requireId(req.params.id, "need"), ngo: req.user._id }, { status: "closed" }, { new: true });
  if (!need) throw new HttpError(404, "NOT_FOUND", "That request doesn't exist.");
  res.json({ need });
}

/** Verified NGOs a citizen can donate to. */
export async function listNgos(req, res) {
  const f = { role: "ngo", partnerVerified: true, status: "active" };
  if (typeof req.query.city === "string" && req.query.city) f["address.city"] = new RegExp(`^${escapeRegex(req.query.city)}$`, "i");
  const ngos = await User.find(f).select("name avatarUrl address.city address.state").limit(50).lean();
  res.json({ ngos });
}

export async function createDonation(req, res) {
  const body = parse(schemas.donation, req.body);
  const ngo = await User.findOne({ _id: requireId(body.ngoId, "NGO"), role: "ngo", partnerVerified: true, status: "active" });
  if (!ngo) throw new HttpError(404, "NOT_FOUND", "That NGO isn't available.");
  const item = await WasteItem.findOne({ _id: requireId(body.itemId), owner: req.user._id });
  if (!item) throw new HttpError(404, "NOT_FOUND", "That item doesn't exist.");
  if (item.status !== "reported") throw new HttpError(409, "ITEM_LOCKED", "This item is already in progress, so it can't be donated.");
  if (item.condition === "not_working") throw new HttpError(400, "NOT_DONATABLE", "Non-working items should go to a recycler. NGOs accept devices that work or can be repaired.");

  const donation = await Donation.create({ donor: req.user._id, ngo: ngo._id, item: item._id, need: body.needId, message: body.message });
  await addEvent(item._id, { type: "donation_pledged", label: `Donation offered to ${ngo.name}`, actor: req.user, status: "donation_pending" });
  await notify(ngo._id, { type: "donation", title: `${req.user.name} offered you "${item.title}"`, body: body.message, link: "/donations" });
  res.status(201).json({ donation });
}

export async function listDonations(req, res) {
  const pg = paging(req.query);
  const f = req.user.role === "ngo" ? { ngo: req.user._id } : req.user.role === "admin" ? {} : { donor: req.user._id };
  if (typeof req.query.status === "string" && req.query.status) f.status = req.query.status;
  const [items, total] = await Promise.all([
    Donation.find(f)
      .sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit)
      .populate("item", "title category condition weightKg images trackingCode")
      .populate("donor", "name phone address")
      .populate("ngo", "name phone address")
      .lean(),
    Donation.countDocuments(f),
  ]);
  // Contact details are shared only once the NGO has accepted, and only with the two people involved.
  // Copy before removing anything: populate hands the same object to every donation of one person.
  const hideContact = (u) => {
    if (!u) return u;
    const { phone: _phone, address, ...rest } = u;
    return { ...rest, address: { city: address?.city } };
  };
  for (const d of items) {
    if (["accepted", "received"].includes(d.status)) continue;
    d.donor = hideContact(d.donor);
    d.ngo = hideContact(d.ngo);
  }
  res.json(pageResult(items, total, pg));
}

async function ngoDonation(req) {
  const d = await Donation.findOne({ _id: requireId(req.params.id, "donation"), ngo: req.user._id });
  if (!d) throw new HttpError(404, "NOT_FOUND", "That donation doesn't exist.");
  return d;
}

export async function respondDonation(req, res) {
  const { accept } = parse(schemas.respond, req.body);
  const d = await ngoDonation(req);
  if (d.status !== "pledged") throw new HttpError(409, "DONATION_CLOSED", "That donation has already been answered.");
  d.status = accept ? "accepted" : "rejected";
  await d.save();
  if (!accept) await addEvent(d.item, { type: "donation_declined", label: "Donation declined", actor: req.user, status: "reported" });
  else await addEvent(d.item, { type: "donation_accepted", label: "Donation accepted", actor: req.user });
  await notify(d.donor, {
    type: "donation", title: accept ? `${req.user.name} accepted your donation` : `${req.user.name} declined your donation`,
    body: accept ? "Open Donations to see their address and phone, and arrange the handover." : "Your item is free again. You can offer it elsewhere or request a pickup.", link: "/donations",
  });
  res.json({ donation: d });
}

export async function receiveDonation(req, res) {
  const d = await ngoDonation(req);
  if (d.status !== "accepted") throw new HttpError(409, "INVALID_TRANSITION", "Accept the donation before marking it received.");
  d.status = "received";
  await d.save();
  await addEvent(d.item, { type: "donated", label: "Received by the NGO", actor: req.user, status: "donated" });
  await award(d.donor, POINT_RULES.item_donated, "Donated an item", `item_donated:${d._id}`);
  await notify(d.donor, { type: "donation", title: "Your donation was received", body: `${req.user.name} confirmed the handover. You earned ${POINT_RULES.item_donated} points.`, link: "/rewards" });
  res.json({ donation: d });
}

export async function cancelDonation(req, res) {
  const d = await Donation.findOne({ _id: requireId(req.params.id, "donation"), donor: req.user._id });
  if (!d) throw new HttpError(404, "NOT_FOUND", "That donation doesn't exist.");
  if (!["pledged", "accepted"].includes(d.status)) throw new HttpError(409, "DONATION_CLOSED", "That donation can't be cancelled any more.");
  d.status = "cancelled";
  await d.save();
  await addEvent(d.item, { type: "donation_cancelled", label: "Donation cancelled", actor: req.user, status: "reported" });
  await notify(d.ngo, { type: "donation", title: `${req.user.name} cancelled a donation offer`, link: "/donations" });
  res.json({ donation: d });
}
