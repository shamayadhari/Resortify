import { Notification } from "../models/Notification.js";

/**
 * Tell someone something happened. Never throws: a failed notification must not break the action that caused it.
 * `link` is an in-app path (for example /pickups/<id>), so the bell can take the person straight there.
 */
export async function notify(userId, { type = "info", title, body = "", link = "" }) {
  if (!userId) return;
  try {
    await Notification.create({ user: userId, type, title: String(title).slice(0, 140), body: String(body).slice(0, 400), link });
  } catch (err) {
    console.error("[notify] failed:", err.message);
  }
}

export async function notifyMany(userIds, payload) {
  const ids = [...new Set(userIds.map(String))];
  await Promise.all(ids.map((id) => notify(id, payload)));
}
