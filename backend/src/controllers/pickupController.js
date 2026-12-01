import { PICKUP_TRANSITIONS, POINT_RULES } from "../lib/catalog.js";
import { escapeRegex, pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Facility } from "../models/Facility.js";
import { Pickup } from "../models/Pickup.js";
import { User } from "../models/User.js";
import { WasteItem } from "../models/WasteItem.js";
import { addEvent } from "../services/lifecycle.js";
import { notify, notifyMany } from "../services/notify.js";
import { award } from "../services/rewards.js";
import { schemas } from "../utils/validation.js";

const POPULATE = [
  { path: "items", select: "title category condition weightKg images status trackingCode" },
  { path: "requester", select: "name phone avatarUrl" },
  { path: "partner", select: "name phone avatarUrl" },
  { path: "facility", select: "name type address location" },
];
/** Verified collectors in the pickup's city hear about it straight away. */
async function notifyNearbyCollectors(pickup, title) {
  const collectors = await User.find({
    role: "collection_partner", partnerVerified: true, status: "active",
    "address.city": new RegExp(`^${escapeRegex(pickup.address.city)}$`, "i"),
  }).select("_id").limit(50).lean();
  await notifyMany(collectors.map((c) => c._id), {
    type: "pickup_open", title,
    body: `${pickup.address.line1}, ${pickup.address.city} · ${new Date(pickup.preferredDate).toDateString()}`,
    link: `/pickups/${pickup._id}`,
  });
}

const INTERVAL_DAYS = { daily: 1, weekly: 7, monthly: 30 };
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

function canSee(pickup, user) {
  if (user.role === "admin") return true;
  if (String(pickup.requester?._id ?? pickup.requester) === String(user._id)) return true;
  if (pickup.partner && String(pickup.partner?._id ?? pickup.partner) === String(user._id)) return true;
  // Verified collectors can look at open requests in their city.
  return user.role === "collection_partner" && user.partnerVerified && pickup.status === "requested" && sameCity(pickup, user);
}
const sameCity = (pickup, user) => !user.address?.city || pickup.address.city.toLowerCase() === user.address.city.toLowerCase();

async function load(req) {
  const p = await Pickup.findById(requireId(req.params.id, "pickup")).populate(POPULATE);
  if (!p || !canSee(p, req.user)) throw new HttpError(404, "NOT_FOUND", "That pickup doesn't exist.");
  return p;
}

export async function createPickup(req, res) {
  const body = parse(schemas.pickup, req.body);
  if (body.preferredDate < startOfToday()) throw new HttpError(400, "VALIDATION_ERROR", "Choose today or a later date.");
  if (!body.items.length && !body.description && body.frequency === "once") {
    throw new HttpError(400, "VALIDATION_ERROR", "Choose at least one item, or describe what we should collect.");
  }

  const items = body.items.length ? await WasteItem.find({ _id: { $in: body.items }, owner: req.user._id }) : [];
  if (items.length !== new Set(body.items).size) throw new HttpError(400, "INVALID_ITEMS", "One of those items isn't yours or doesn't exist.");
  const busy = items.find((i) => i.status !== "reported");
  if (busy) throw new HttpError(409, "ITEM_LOCKED", `"${busy.title}" is already in progress, so it can't be added to a new pickup.`);

  const weight = body.estimatedWeightKg || items.reduce((n, i) => n + i.weightKg, 0);
  const pickup = await Pickup.create({
    ...body,
    items: items.map((i) => i._id),
    requester: req.user._id,
    estimatedWeightKg: Math.round(weight * 100) / 100,
    history: [{ status: "requested", by: req.user._id, note: "Pickup requested" }],
  });
  for (const item of items) {
    await WasteItem.updateOne({ _id: item._id }, { pickup: pickup._id });
    await addEvent(item._id, { type: "pickup_requested", label: "Pickup requested", actor: req.user, status: "pickup_requested" });
  }
  await notifyNearbyCollectors(pickup, `New pickup request in ${pickup.address.city}`);
  res.status(201).json({ pickup: await pickup.populate(POPULATE) });
}

export async function listPickups(req, res) {
  const pg = paging(req.query);
  const filter = {};
  const { role } = req.user;
  const scope = req.query.scope;

  if (role === "collection_partner") {
    if (scope === "open") {
      if (!req.user.partnerVerified) return res.json(pageResult([], 0, pg));
      filter.status = "requested";
      if (req.user.address?.city) filter["address.city"] = new RegExp(`^${req.user.address.city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    } else filter.partner = req.user._id;
  } else if (role === "admin") {
    // all pickups
  } else if (role === "citizen" || role === "organization") {
    filter.requester = req.user._id;
  } else {
    // dealers, recyclers, NGOs: pickups delivered to their facilities
    const mine = await Facility.find({ owner: req.user._id }).distinct("_id");
    filter.facility = { $in: mine };
  }
  if (typeof req.query.status === "string" && req.query.status) filter.status = req.query.status;

  const [items, total] = await Promise.all([
    Pickup.find(filter).sort({ preferredDate: scope === "open" ? 1 : -1, createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate(POPULATE).lean(),
    Pickup.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, pg));
}

export async function getPickup(req, res) {
  res.json({ pickup: await load(req) });
}

export async function acceptPickup(req, res) {
  if (req.user.role !== "collection_partner") throw new HttpError(403, "FORBIDDEN", "Only collection partners can accept pickups.");
  const p = await Pickup.findOneAndUpdate(
    { _id: requireId(req.params.id, "pickup"), status: "requested" },
    { $set: { status: "accepted", partner: req.user._id }, $push: { history: { status: "accepted", by: req.user._id, note: `Accepted by ${req.user.name}` } } },
    { new: true },
  );
  if (!p) throw new HttpError(409, "PICKUP_UNAVAILABLE", "This pickup was already taken or cancelled.");
  for (const id of p.items) await addEvent(id, { type: "accepted", label: "Collector assigned", note: req.user.name, actor: req.user });
  await notify(p.requester, { type: "pickup", title: `${req.user.name} accepted your pickup`, body: "They'll be in touch. You can follow every step on the pickup page.", link: `/pickups/${p._id}` });
  res.json({ pickup: await p.populate(POPULATE) });
}

export async function updatePickupStatus(req, res) {
  const body = parse(schemas.pickupStatus, req.body);
  const p = await load(req);
  if (req.user.role !== "admin" && String(p.partner?._id) !== String(req.user._id)) {
    throw new HttpError(403, "FORBIDDEN", "Only the assigned collector can update this pickup.");
  }
  if (!PICKUP_TRANSITIONS[p.status]?.includes(body.status)) {
    throw new HttpError(409, "INVALID_TRANSITION", `A pickup that is "${p.status.replace("_", " ")}" can't move to "${body.status.replace("_", " ")}".`);
  }

  const set = { status: body.status };
  if (body.status === "collected") {
    if (!body.verifiedWeightKg) throw new HttpError(400, "VALIDATION_ERROR", "Enter the weight you measured so the citizen sees a fair figure.");
    set.verifiedWeightKg = body.verifiedWeightKg;
    if (body.payoutInr !== undefined) set.payoutInr = body.payoutInr;
  }
  let facility;
  if (body.status === "delivered") {
    if (!body.facilityId) throw new HttpError(400, "VALIDATION_ERROR", "Choose the facility you delivered to.");
    facility = await Facility.findOne({ _id: requireId(body.facilityId, "facility"), active: true });
    if (!facility) throw new HttpError(400, "INVALID_FACILITY", "That facility doesn't exist.");
    set.facility = facility._id;
  }

  const updated = await Pickup.findOneAndUpdate(
    { _id: p._id, status: p.status },
    { $set: set, $push: { history: { status: body.status, by: req.user._id, note: body.note } } },
    { new: true },
  );
  if (!updated) throw new HttpError(409, "PICKUP_CHANGED", "This pickup just changed. Refresh and try again.");

  const labels = { on_the_way: "Collector on the way", collected: "Collected", delivered: `Delivered to ${facility?.name}`, cancelled: "Pickup cancelled by collector" };
  const itemStatus = { collected: "collected", delivered: "delivered", cancelled: "reported" }[body.status];
  const totalOwn = p.items.reduce((n, i) => n + (i.weightKg ?? 0), 0) || 1;

  for (const item of p.items) {
    const patch = {};
    if (body.status === "collected") patch.collectedWeightKg = Math.round(body.verifiedWeightKg * (item.weightKg / totalOwn) * 100) / 100;
    if (body.status === "delivered") patch.facility = facility._id;
    if (body.status === "cancelled") patch.pickup = null;
    if (Object.keys(patch).length) await WasteItem.updateOne({ _id: item._id }, patch);
    if (labels[body.status]) await addEvent(item._id, { type: body.status, label: labels[body.status], note: body.note, actor: req.user, status: itemStatus });
  }

  if (body.status === "delivered") {
    await award(updated.requester, POINT_RULES.pickup_completed, "Pickup completed", `pickup_completed:${updated._id}`);
    const days = INTERVAL_DAYS[updated.frequency];
    if (days && !updated.nextCreated) {
      await Pickup.updateOne({ _id: updated._id }, { nextCreated: true });
      const next = new Date(updated.preferredDate);
      do next.setDate(next.getDate() + days);
      while (next < startOfToday());
      await Pickup.create({
        requester: updated.requester, description: updated.description, address: updated.address, slot: updated.slot,
        frequency: updated.frequency, notes: updated.notes, preferredDate: next, recurringParent: updated._id,
        history: [{ status: "requested", by: updated.requester, note: `Repeat of an earlier ${updated.frequency} pickup` }],
      });
    }
  }
  const say = {
    on_the_way: ["Your collector is on the way", `${req.user.name} is heading to you.`],
    collected: ["Your items were collected", `Measured weight: ${body.verifiedWeightKg} kg.${body.payoutInr ? ` Paid: ₹${body.payoutInr}.` : ""}`],
    delivered: ["Your items reached the recycler", `Delivered to ${facility?.name}. You earned points.`],
    cancelled: ["Your pickup was cancelled by the collector", body.note || "You can request a new pickup."],
  }[body.status];
  if (say) await notify(updated.requester, { type: "pickup", title: say[0], body: say[1], link: `/pickups/${updated._id}` });
  res.json({ pickup: await updated.populate(POPULATE) });
}

/** A collector who can't make it hands the pickup back, so another collector can take it (instead of it dying). */
export async function releasePickup(req, res) {
  const p = await Pickup.findOneAndUpdate(
    { _id: requireId(req.params.id, "pickup"), partner: req.user._id, status: { $in: ["accepted", "on_the_way"] } },
    { $set: { status: "requested" }, $unset: { partner: "" }, $push: { history: { status: "requested", by: req.user._id, note: `${req.user.name} couldn't make it. Looking for another collector` } } },
    { new: true },
  );
  if (!p) throw new HttpError(409, "INVALID_TRANSITION", "You can only release a pickup you accepted and haven't collected yet.");
  for (const id of p.items) await addEvent(id, { type: "released", label: "Collector unassigned. Looking for another collector", actor: req.user });
  await notify(p.requester, { type: "pickup", title: "Your collector can't make it", body: "Your pickup is open again for other collectors. Nothing else to do.", link: `/pickups/${p._id}` });
  await notifyNearbyCollectors(p, `Pickup open again in ${p.address.city}`);
  res.json({ pickup: await p.populate(POPULATE) });
}

export async function cancelPickup(req, res) {
  const p = await load(req);
  if (String(p.requester?._id) !== String(req.user._id)) throw new HttpError(403, "FORBIDDEN", "Only the person who requested this pickup can cancel it.");
  if (!["requested", "accepted"].includes(p.status)) throw new HttpError(409, "INVALID_TRANSITION", "It's too late to cancel. The collector already has your items.");
  p.status = "cancelled";
  p.nextCreated = true; // a cancelled recurring pickup stops repeating
  p.history.push({ status: "cancelled", by: req.user._id, note: "Cancelled by requester" });
  await p.save();
  for (const item of p.items) {
    await WasteItem.updateOne({ _id: item._id }, { $set: { pickup: null } });
    await addEvent(item._id, { type: "cancelled", label: "Pickup cancelled", actor: req.user, status: "reported" });
  }
  if (p.partner) await notify(p.partner._id, { type: "pickup", title: "A pickup you accepted was cancelled", body: `${req.user.name} cancelled the pickup on ${new Date(p.preferredDate).toDateString()}.`, link: `/pickups/${p._id}` });
  res.json({ pickup: p });
}
