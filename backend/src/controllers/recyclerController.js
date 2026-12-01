import crypto from "node:crypto";

import { POINT_RULES } from "../lib/catalog.js";
import { pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Facility } from "../models/Facility.js";
import { WasteItem } from "../models/WasteItem.js";
import { addEvent } from "../services/lifecycle.js";
import { notify } from "../services/notify.js";
import { award } from "../services/rewards.js";
import { schemas } from "../utils/validation.js";

const myFacilityIds = (user) => Facility.find({ owner: user._id }).distinct("_id");

/** ?stage=incoming (delivered, not yet weighed) | received (weighed, awaiting processing) | processed */
export async function recyclerItems(req, res) {
  const pg = paging(req.query);
  const ids = await myFacilityIds(req.user);
  const stage = req.query.stage ?? "incoming";
  const filter = { facility: { $in: ids } };
  if (stage === "processed") filter.status = "processed";
  else {
    filter.status = "delivered";
    filter.receivedWeightKg = stage === "received" ? { $exists: true } : { $exists: false };
  }
  const [items, total] = await Promise.all([
    WasteItem.find(filter).sort({ updatedAt: -1 }).skip(pg.skip).limit(pg.limit).populate("facility", "name").lean(),
    WasteItem.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, pg));
}

async function myItem(req) {
  const item = await WasteItem.findById(requireId(req.params.id));
  const ids = (await myFacilityIds(req.user)).map(String);
  if (!item || !item.facility || !ids.includes(String(item.facility))) throw new HttpError(404, "NOT_FOUND", "That item isn't at one of your facilities.");
  return item;
}

export async function receiveItem(req, res) {
  const { receivedWeightKg } = parse(schemas.recyclerReceive, req.body);
  const item = await myItem(req);
  if (item.status !== "delivered") throw new HttpError(409, "INVALID_TRANSITION", "This item isn't waiting to be received.");
  item.receivedWeightKg = receivedWeightKg;
  await item.save();
  const was = item.collectedWeightKg;
  const off = was && Math.abs(receivedWeightKg - was) / was > 0.2;
  await addEvent(item._id, {
    type: "received",
    label: "Weighed at the facility",
    note: `${receivedWeightKg} kg${off ? ` (the collector recorded ${was} kg)` : ""}`,
    actor: req.user,
  });
  await notify(item.owner, {
    type: "recycling", title: `"${item.title}" was weighed at the recycler`, body: `Intake weight ${receivedWeightKg} kg.${off ? ` The collector recorded ${was} kg, so the difference is noted on the item's journey.` : ""}`,
    link: `/items/${item._id}`,
  });
  res.json({ item, weightMismatch: !!off });
}

export async function processItem(req, res) {
  const { recoveredMaterials, note } = parse(schemas.recyclerProcess, req.body);
  const item = await myItem(req);
  if (item.status !== "delivered" || item.receivedWeightKg == null) throw new HttpError(409, "INVALID_TRANSITION", "Weigh the item at intake before processing it.");
  const total = recoveredMaterials.reduce((n, m) => n + m.kg, 0);
  if (total > item.receivedWeightKg * 1.01) throw new HttpError(400, "VALIDATION_ERROR", "Recovered materials can't weigh more than the item did.");

  item.status = "processed";
  item.certificate = {
    id: `RSF-CERT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    issuedAt: new Date(),
    recycler: req.user._id,
    recoveredMaterials,
  };
  await item.save();
  await addEvent(item._id, { type: "processed", label: "Recycled. Certificate issued", note: note || item.certificate.id, actor: req.user });
  await notify(item.owner, { type: "recycling", title: `"${item.title}" was recycled`, body: `Certificate ${item.certificate.id} issued. Open the item to see what was recovered.`, link: `/items/${item._id}` });
  await award(item.owner, Math.min(100, Math.round(item.receivedWeightKg * POINT_RULES.per_kg_recycled)), "Item recycled responsibly", `item_recycled:${item._id}`);
  res.json({ item });
}
