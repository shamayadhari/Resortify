import { pageResult, paging, requireId } from "../lib/http.js";
import { HttpError } from "../middleware/errors.js";
import { Notification } from "../models/Notification.js";

export async function list(req, res) {
  const pg = paging(req.query, { defaultLimit: 20 });
  const f = { user: req.user._id };
  if (req.query.unread === "true") f.read = false;
  const [items, total, unread] = await Promise.all([
    Notification.find(f).sort({ at: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    Notification.countDocuments(f),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ ...pageResult(items, total, pg), unread });
}

export async function unreadCount(req, res) {
  res.json({ unread: await Notification.countDocuments({ user: req.user._id, read: false }) });
}

export async function markRead(req, res) {
  const n = await Notification.findOneAndUpdate({ _id: requireId(req.params.id, "notification"), user: req.user._id }, { read: true }, { new: true });
  if (!n) throw new HttpError(404, "NOT_FOUND", "That notification doesn't exist.");
  res.json({ notification: n });
}

export async function markAllRead(req, res) {
  const r = await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ updated: r.modifiedCount });
}
