import { BADGES, LEVELS } from "../lib/catalog.js";
import { Donation } from "../models/Donation.js";
import { Post } from "../models/Community.js";
import { RewardTxn } from "../models/Reward.js";
import { User } from "../models/User.js";
import { WasteItem } from "../models/WasteItem.js";

/** Pay points once per `key` (e.g. "item_reported:<id>"). A repeat call is a no-op. Never throws into the caller's flow. */
export async function award(userId, points, reason, key) {
  if (!points) return false;
  try {
    await RewardTxn.create({ user: userId, points, reason, key });
  } catch (err) {
    if (err?.code === 11000) return false;
    console.error("[rewards] award failed:", err.message);
    return false;
  }
  await User.updateOne({ _id: userId }, { $inc: { points } });
  return true;
}

export function levelFor(points) {
  const current = [...LEVELS].reverse().find((l) => points >= l.min) ?? LEVELS[0];
  const next = LEVELS.find((l) => l.min > points) ?? null;
  return { name: current.name, next: next ? { name: next.name, at: next.min } : null };
}

export async function badgesFor(userId) {
  const [items, recycled, donations, posts] = await Promise.all([
    WasteItem.countDocuments({ owner: userId }),
    WasteItem.aggregate([{ $match: { owner: userId, status: "processed" } }, { $group: { _id: null, kg: { $sum: "$receivedWeightKg" } } }]),
    Donation.countDocuments({ donor: userId, status: "received" }),
    Post.countDocuments({ author: userId }),
  ]);
  const stats = { items, recycledKg: recycled[0]?.kg ?? 0, donations, posts };
  return BADGES.map((b) => ({ key: b.key, label: b.label, earned: b.test(stats) }));
}
