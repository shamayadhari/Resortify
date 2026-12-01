import { pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Facility } from "../models/Facility.js";
import { audit } from "../services/audit.js";
import { addEvent } from "../services/lifecycle.js";
import { notify } from "../services/notify.js";
import { WasteItem } from "../models/WasteItem.js";
import { schemas } from "../utils/validation.js";

const TYPE_FOR_ROLE = {
  recycler: ["recycler", "collection_point"],
  scrap_dealer: ["scrap_dealer", "collection_point"],
  collection_partner: ["collection_point"],
  ngo: ["ngo", "collection_point"],
};

/** Facilities near a point (lat, lng, radiusKm) or in a city. Public data: verified ones sort first. */
export async function listFacilities(req, res) {
  const { lat, lng } = req.query;
  const radiusKm = Math.min(200, Math.max(1, Number(req.query.radiusKm) || 25));
  const match = { active: true };
  if (typeof req.query.type === "string" && req.query.type) match.type = req.query.type;
  if (typeof req.query.category === "string" && req.query.category) match.acceptedCategories = req.query.category;
  if (req.query.verified === "true") match.verified = true;
  if (typeof req.query.city === "string" && req.query.city) match["address.city"] = new RegExp(`^${req.query.city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

  let items;
  if (lat !== undefined && lng !== undefined && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
    items = await Facility.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [Number(lng), Number(lat)] },
          distanceField: "distanceM",
          maxDistance: radiusKm * 1000,
          query: match,
          spherical: true,
        },
      },
      { $limit: 100 },
      { $addFields: { distanceKm: { $round: [{ $divide: ["$distanceM", 1000] }, 1] } } },
      { $project: { distanceM: 0, __v: 0 } },
    ]);
  } else {
    items = await Facility.find(match).sort({ verified: -1, name: 1 }).limit(100).lean();
  }
  res.json({ items });
}

export async function getFacility(req, res) {
  const f = await Facility.findById(requireId(req.params.id, "facility")).lean();
  if (!f || (!f.active && String(f.owner) !== String(req.user._id) && req.user.role !== "admin")) {
    throw new HttpError(404, "NOT_FOUND", "That facility doesn't exist.");
  }
  res.json({ facility: f });
}

export async function myFacilities(req, res) {
  res.json({ items: await Facility.find({ owner: req.user._id }).sort({ createdAt: -1 }).lean() });
}

function toDoc(body) {
  const { lat, lng, ...rest } = body;
  return { ...rest, location: { type: "Point", coordinates: [lng, lat] } };
}

function checkType(user, type) {
  const allowed = TYPE_FOR_ROLE[user.role];
  if (user.role !== "admin" && !allowed?.includes(type)) {
    throw new HttpError(400, "TYPE_NOT_ALLOWED", "Your account type can't register that kind of facility.");
  }
}

export async function createFacility(req, res) {
  const body = parse(schemas.facility, req.body);
  checkType(req.user, body.type);
  if ((await Facility.countDocuments({ owner: req.user._id })) >= 20) {
    throw new HttpError(400, "LIMIT_REACHED", "You can list up to 20 facilities.");
  }
  const f = await Facility.create({ ...toDoc(body), owner: req.user._id, verified: false });
  res.status(201).json({ facility: f });
}

export async function updateFacility(req, res) {
  const f = await Facility.findById(requireId(req.params.id, "facility"));
  if (!f || (String(f.owner) !== String(req.user._id) && req.user.role !== "admin")) throw new HttpError(404, "NOT_FOUND", "That facility doesn't exist.");
  const body = parse(schemas.facility, req.body);
  checkType(req.user, body.type);
  const doc = toDoc(body);
  // Moving a verified place or changing what it is makes the earlier check meaningless.
  if (f.verified && (f.type !== body.type || f.location.coordinates.join() !== doc.location.coordinates.join())) f.verified = false;
  f.set(doc);
  await f.save();
  res.json({ facility: f });
}

export async function deleteFacility(req, res) {
  const f = await Facility.findById(requireId(req.params.id, "facility"));
  if (!f || (String(f.owner) !== String(req.user._id) && req.user.role !== "admin")) throw new HttpError(404, "NOT_FOUND", "That facility doesn't exist.");
  await f.deleteOne();
  res.json({ message: "Facility removed." });
}

export async function verifyFacility(req, res) {
  const verified = req.body?.verified !== false;
  const f = await Facility.findByIdAndUpdate(requireId(req.params.id, "facility"), { verified }, { new: true });
  if (!f) throw new HttpError(404, "NOT_FOUND", "That facility doesn't exist.");
  await audit(req, verified ? "facility.verify" : "facility.unverify", { kind: "Facility", id: String(f._id) });
  await notify(f.owner, { type: "verify", title: verified ? `${f.name} is now verified` : `${f.name} lost its verified badge`, body: verified ? "It now shows a Verified badge on the map." : "Contact the team if you think this is a mistake.", link: "/facilities" });
  res.json({ facility: f });
}

export async function adminFacilities(req, res) {
  const pg = paging(req.query);
  const filter = {};
  if (req.query.verified === "false") filter.verified = false;
  const [items, total] = await Promise.all([
    Facility.find(filter).sort({ verified: 1, createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate("owner", "name email role").lean(),
    Facility.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, pg));
}

/**
 * Walk-in drop-off: the owner takes items to a recycler themselves. The items land on that recycler's desk
 * exactly like a collector's delivery, so the recycler can weigh and process them.
 */
export async function dropOff(req, res) {
  const { items: ids } = parse(schemas.dropoff, req.body);
  const facility = await Facility.findOne({ _id: requireId(req.params.id, "facility"), active: true });
  if (!facility) throw new HttpError(404, "NOT_FOUND", "That facility doesn't exist.");
  if (facility.type !== "recycler") throw new HttpError(400, "NOT_A_RECYCLER", "Only recycler facilities take walk-in drop-offs here. Use a pickup or donation for the rest.");
  const items = await WasteItem.find({ _id: { $in: ids }, owner: req.user._id });
  if (items.length !== new Set(ids).size) throw new HttpError(400, "INVALID_ITEMS", "One of those items isn't yours or doesn't exist.");
  const busy = items.find((i) => i.status !== "reported");
  if (busy) throw new HttpError(409, "ITEM_LOCKED", `"${busy.title}" is already in progress, so it can't be dropped off.`);
  for (const item of items) {
    item.facility = facility._id;
    item.status = "delivered";
    await item.save();
    await addEvent(item._id, { type: "delivered", label: `Dropped off at ${facility.name}`, note: "Brought in by the owner", actor: req.user });
  }
  await notify(facility.owner, { type: "dropoff", title: `${items.length} item(s) dropped off at ${facility.name}`, body: `From ${req.user.name}. Weigh them on your recycling desk.`, link: "/recycler" });
  res.status(201).json({ items });
}
