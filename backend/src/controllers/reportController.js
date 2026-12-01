import { pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Donation } from "../models/Donation.js";
import { Listing } from "../models/Listing.js";
import { Pickup } from "../models/Pickup.js";
import { Report } from "../models/Report.js";
import { User } from "../models/User.js";
import { WasteItem } from "../models/WasteItem.js";
import { audit } from "../services/audit.js";
import { notify, notifyMany } from "../services/notify.js";
import { schemas } from "../utils/validation.js";

const same = (a, b) => String(a) === String(b);

/** Checks the person is really involved with what they report, and returns a short label for the admin. */
async function resolveTarget(user, t) {
  const id = requireId(t.id, t.kind);
  const gone = () => new HttpError(404, "NOT_FOUND", `We couldn't find that ${t.kind}.`);
  if (t.kind === "pickup") {
    const p = await Pickup.findById(id).lean();
    if (!p || !(same(p.requester, user._id) || (p.partner && same(p.partner, user._id)))) throw gone();
    return `Pickup on ${new Date(p.preferredDate).toISOString().slice(0, 10)} (${p.status})`;
  }
  if (t.kind === "item") {
    const i = await WasteItem.findById(id).lean();
    if (!i || !same(i.owner, user._id)) throw gone();
    return `Item: ${i.title}`;
  }
  if (t.kind === "donation") {
    const d = await Donation.findById(id).populate("item", "title").lean();
    if (!d || !(same(d.donor, user._id) || same(d.ngo, user._id))) throw gone();
    return `Donation: ${d.item?.title ?? ""}`;
  }
  if (t.kind === "listing") {
    const l = await Listing.findById(id).lean();
    if (!l) throw gone();
    return `Listing: ${l.title}`;
  }
  const u = await User.findById(id).select("name role").lean();
  if (!u || same(u._id, user._id)) throw gone();
  return `User: ${u.name} (${u.role})`;
}

export async function createReport(req, res) {
  const body = parse(schemas.report, req.body);
  const open = await Report.countDocuments({ reporter: req.user._id, status: { $in: ["open", "in_review"] } });
  if (open >= 10) throw new HttpError(429, "RATE_LIMITED", "You already have 10 open reports. Please wait for the team to respond.");
  const target = body.target ? { ...body.target, label: await resolveTarget(req.user, body.target) } : undefined;
  const report = await Report.create({ reporter: req.user._id, reporterRole: req.user.role, kind: body.kind, subject: body.subject, message: body.message, target });
  const admins = await User.find({ role: "admin", status: "active" }).select("_id").lean();
  await notifyMany(admins.map((a) => a._id), { type: "report", title: `New ${body.kind}: ${body.subject}`, body: `From ${req.user.name}`, link: "/admin/reports" });
  res.status(201).json({ report });
}

export async function myReports(req, res) {
  const pg = paging(req.query, { defaultLimit: 10 });
  const f = { reporter: req.user._id };
  const [items, total] = await Promise.all([Report.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(), Report.countDocuments(f)]);
  res.json(pageResult(items, total, pg));
}

export async function adminReports(req, res) {
  const pg = paging(req.query);
  const f = {};
  if (typeof req.query.status === "string" && req.query.status) f.status = req.query.status;
  if (typeof req.query.kind === "string" && req.query.kind) f.kind = req.query.kind;
  const [items, total] = await Promise.all([
    Report.find(f).sort({ status: 1, createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate("reporter", "name email phone role").populate("handledBy", "name").lean(),
    Report.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
}

export async function updateReport(req, res) {
  const { status, adminNote } = parse(schemas.reportUpdate, req.body);
  const r = await Report.findById(requireId(req.params.id, "report"));
  if (!r) throw new HttpError(404, "NOT_FOUND", "That report doesn't exist.");
  r.status = status;
  r.adminNote = adminNote;
  r.handledBy = req.user._id;
  r.handledAt = new Date();
  await r.save();
  await audit(req, `report.${status}`, { kind: "Report", id: String(r._id) });
  await notify(r.reporter, { type: "report", title: `Update on "${r.subject}": ${status.replace("_", " ")}`, body: adminNote, link: "/support" });
  res.json({ report: r });
}
