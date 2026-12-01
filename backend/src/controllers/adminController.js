import crypto from "node:crypto";

import bcrypt from "bcryptjs";

import { env } from "../config/env.js";
import { escapeRegex, pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Post } from "../models/Community.js";
import { AuditLog } from "../models/AuditLog.js";
import { ContactMessage } from "../models/ContactMessage.js";
import { User } from "../models/User.js";
import { audit } from "../services/audit.js";
import { notify } from "../services/notify.js";
import { schemas } from "../utils/validation.js";

export async function listUsers(req, res) {
  const pg = paging(req.query);
  const f = {};
  if (typeof req.query.role === "string" && req.query.role) f.role = req.query.role;
  if (typeof req.query.status === "string" && req.query.status) f.status = req.query.status;
  if (req.query.pending === "true") Object.assign(f, { role: { $in: ["scrap_dealer", "recycler", "collection_partner", "ngo"] }, partnerVerified: false });
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const re = new RegExp(escapeRegex(req.query.q.trim().slice(0, 60)), "i");
    f.$or = [{ name: re }, { email: re }];
  }
  const [items, total] = await Promise.all([User.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(), User.countDocuments(f)]);
  res.json(pageResult(items.map(({ passwordHash, passwordChangedAt, __v, ...u }) => u), total, pg));
}

export async function updateUser(req, res) {
  const patch = parse(schemas.adminUser, req.body);
  const user = await User.findById(requireId(req.params.id, "user"));
  if (!user) throw new HttpError(404, "NOT_FOUND", "That user doesn't exist.");
  if (String(user._id) === String(req.user._id) && patch.status === "suspended") throw new HttpError(400, "VALIDATION_ERROR", "You can't suspend your own account.");
  if (user.role === "admin" && patch.status === "suspended") throw new HttpError(400, "VALIDATION_ERROR", "Administrator accounts can't be suspended here.");
  Object.assign(user, patch);
  await user.save();
  await audit(req, "user.update", { kind: "User", id: String(user._id) }, patch);
  if (patch.partnerVerified !== undefined) {
    await notify(user._id, {
      type: "verify", title: patch.partnerVerified ? "Your account is verified" : "Your verification was removed",
      body: patch.partnerVerified ? "You can now take actions: accept pickups, receive items, make offers and post needs." : "Contact the team if you think this is a mistake.", link: "/dashboard",
    });
  }
  res.json({ user });
}

export async function listContact(req, res) {
  const pg = paging(req.query);
  const f = req.query.handled === "false" ? { handled: false } : {};
  const [items, total] = await Promise.all([ContactMessage.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(), ContactMessage.countDocuments(f)]);
  res.json(pageResult(items, total, pg));
}

export async function handleContact(req, res) {
  const m = await ContactMessage.findByIdAndUpdate(requireId(req.params.id, "message"), { handled: req.body?.handled !== false }, { new: true });
  if (!m) throw new HttpError(404, "NOT_FOUND", "That message doesn't exist.");
  res.json({ message: m });
}

export async function reportedPosts(req, res) {
  const posts = await Post.find({ "reports.0": { $exists: true } }).sort({ updatedAt: -1 }).limit(50).populate("author", "name email").lean();
  res.json({ posts: posts.map((p) => ({ ...p, reportCount: p.reports.length, reports: undefined, likes: undefined })) });
}

export async function setPostStatus(req, res) {
  const status = req.body?.status === "hidden" ? "hidden" : "visible";
  const p = await Post.findByIdAndUpdate(requireId(req.params.id, "post"), { status, ...(status === "visible" ? { reports: [] } : {}) }, { new: true });
  if (!p) throw new HttpError(404, "NOT_FOUND", "That post doesn't exist.");
  await audit(req, `post.${status}`, { kind: "Post", id: String(p._id) });
  res.json({ post: p });
}

export async function auditLog(req, res) {
  const pg = paging(req.query, { defaultLimit: 30, maxLimit: 100 });
  const [items, total] = await Promise.all([
    AuditLog.find().sort({ at: -1 }).skip(pg.skip).limit(pg.limit).populate("actor", "name").lean(),
    AuditLog.countDocuments(),
  ]);
  res.json(pageResult(items, total, pg));
}

/**
 * There is no e-mail yet, so a forgotten password is fixed by an administrator. This sets a one-time temporary
 * password (shown once, never stored in plain text) and signs the person out everywhere. Ask them to change it in Profile.
 */
export async function resetPassword(req, res) {
  const user = await User.findById(requireId(req.params.id, "user"));
  if (!user) throw new HttpError(404, "NOT_FOUND", "That user doesn't exist.");
  if (user.role === "admin") throw new HttpError(400, "VALIDATION_ERROR", "Administrator passwords can't be reset here. Use the seed script.");
  const tempPassword = `Rs${crypto.randomInt(1000, 9999)}-${crypto.randomBytes(4).toString("hex")}`;
  user.passwordHash = await bcrypt.hash(tempPassword, env.BCRYPT_COST);
  user.passwordChangedAt = new Date();
  await user.save();
  await audit(req, "user.reset_password", { kind: "User", id: String(user._id) });
  res.json({ tempPassword, email: user.email, note: "Shown once. Share it privately and ask them to change it in Profile." });
}
