import crypto from "node:crypto";

import { escapeRegex, pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Drive } from "../models/Drive.js";
import { notify } from "../services/notify.js";
import { schemas } from "../utils/validation.js";

const POP = [{ path: "organization", select: "name avatarUrl" }, { path: "claimedBy", select: "name phone" }];
const CO2_PER_KG = 20; // blended indicative factor

export async function createDrive(req, res) {
  const body = parse(schemas.drive, req.body);
  if (body.date < new Date(new Date().setHours(0, 0, 0, 0))) throw new HttpError(400, "VALIDATION_ERROR", "Choose today or a later date.");
  res.status(201).json({ drive: await Drive.create({ ...body, organization: req.user._id }) });
}

export async function listDrives(req, res) {
  const pg = paging(req.query);
  const { role } = req.user;
  const f = {};
  if (role === "organization") f.organization = req.user._id;
  else if (role === "collection_partner" || role === "recycler") {
    if (req.query.scope === "mine") f.claimedBy = req.user._id;
    else {
      f.status = "open";
      const city = req.user.address?.city;
      if (city) f["address.city"] = new RegExp(`^${escapeRegex(city)}$`, "i");
    }
  } else if (role !== "admin") throw new HttpError(403, "FORBIDDEN", "You don't have access to that.");
  if (typeof req.query.status === "string" && req.query.status && role !== "collection_partner" && role !== "recycler") f.status = req.query.status;
  const [items, total] = await Promise.all([
    Drive.find(f).sort({ date: 1 }).skip(pg.skip).limit(pg.limit).populate(POP).lean(),
    Drive.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
}

async function visible(req) {
  const d = await Drive.findById(requireId(req.params.id, "drive")).populate(POP);
  const uid = String(req.user._id);
  const ok = d && (req.user.role === "admin" || String(d.organization._id) === uid || String(d.claimedBy?._id) === uid);
  if (!ok) throw new HttpError(404, "NOT_FOUND", "That drive doesn't exist.");
  return d;
}

export async function claimDrive(req, res) {
  const d = await Drive.findOneAndUpdate({ _id: requireId(req.params.id, "drive"), status: "open" }, { status: "claimed", claimedBy: req.user._id }, { new: true });
  if (!d) throw new HttpError(409, "DRIVE_UNAVAILABLE", "This drive was already claimed or cancelled.");
  await notify(d.organization, { type: "drive", title: `${req.user.name} claimed "${d.title}"`, body: "They will collect on the drive date.", link: "/drives" });
  res.json({ drive: await d.populate(POP) });
}

export async function completeDrive(req, res) {
  const body = parse(schemas.driveComplete, req.body);
  const d = await Drive.findOne({ _id: requireId(req.params.id, "drive"), claimedBy: req.user._id, status: "claimed" });
  if (!d) throw new HttpError(404, "NOT_FOUND", "That drive isn't yours to complete.");
  Object.assign(d, { ...body, status: "completed", completedAt: new Date(), certificateId: `RSF-DRV-${crypto.randomBytes(4).toString("hex").toUpperCase()}` });
  await d.save();
  await notify(d.organization, { type: "drive", title: `"${d.title}" is complete`, body: `${d.actualWeightKg} kg collected. Open Drives to see the report.`, link: "/drives" });
  res.json({ drive: await d.populate(POP) });
}

export async function cancelDrive(req, res) {
  const d = await Drive.findOne({ _id: requireId(req.params.id, "drive"), organization: req.user._id, status: { $in: ["open", "claimed"] } });
  if (!d) throw new HttpError(404, "NOT_FOUND", "That drive can't be cancelled.");
  d.status = "cancelled";
  await d.save();
  if (d.claimedBy) await notify(d.claimedBy, { type: "drive", title: `"${d.title}" was cancelled by the organiser`, link: "/drives" });
  res.json({ drive: d });
}

/** Printable summary for a completed drive (compliance / CSR reporting). */
export async function driveReport(req, res) {
  const d = await visible(req);
  if (d.status !== "completed") throw new HttpError(409, "DRIVE_NOT_COMPLETE", "The report is available once the drive is completed.");
  res.json({
    report: {
      certificateId: d.certificateId,
      title: d.title,
      organization: d.organization.name,
      collectedBy: d.claimedBy?.name ?? null,
      date: d.date,
      completedAt: d.completedAt,
      address: d.address,
      itemCount: d.itemCount,
      actualWeightKg: d.actualWeightKg,
      co2KgAvoidedEstimate: Math.round(d.actualWeightKg * CO2_PER_KG),
      co2Note: "Indicative estimate using a blended factor, not a lab measurement.",
    },
  });
}
