import { CATEGORIES } from "../lib/catalog.js";
import { Donation } from "../models/Donation.js";
import { Drive } from "../models/Drive.js";
import { Facility } from "../models/Facility.js";
import { Listing } from "../models/Listing.js";
import { Pickup } from "../models/Pickup.js";
import { User } from "../models/User.js";
import { WasteItem } from "../models/WasteItem.js";

const RECOVERED = ["processed", "donated", "sold"];

/** Last `n` calendar months as "YYYY-MM", oldest first, so charts have no gaps. */
function lastMonths(n = 6) {
  const out = [];
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}
const since = (months) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() - (months - 1), 1);
};
const fill = (months, rows, field = "n") => months.map((m) => ({ month: m, value: rows.find((r) => r._id === m)?.[field] ?? 0 }));
const monthKey = { $dateToString: { format: "%Y-%m", date: "$createdAt" } };

function co2(rows) {
  return Math.round(rows.reduce((n, r) => n + (r.kg ?? 0) * (CATEGORIES[r._id]?.co2PerKg ?? 10) * 0.6, 0));
}

/** One person's impact. CO2 is an indicative estimate: weight x a per-category factor x 0.6 (average recovery share). */
export async function myImpact(req, res) {
  const owner = req.user._id;
  const months = lastMonths(6);
  const [byStatus, recovered, byCategory, monthly] = await Promise.all([
    WasteItem.aggregate([{ $match: { owner } }, { $group: { _id: "$status", n: { $sum: 1 }, kg: { $sum: "$weightKg" } } }]),
    WasteItem.aggregate([{ $match: { owner, status: { $in: RECOVERED } } }, { $group: { _id: "$category", n: { $sum: 1 }, kg: { $sum: "$weightKg" } } }]),
    WasteItem.aggregate([{ $match: { owner } }, { $group: { _id: "$category", n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    WasteItem.aggregate([{ $match: { owner, createdAt: { $gte: since(6) } } }, { $group: { _id: monthKey, n: { $sum: 1 } } }]),
  ]);
  res.json({
    totals: {
      items: byStatus.reduce((n, r) => n + r.n, 0),
      weightKg: Math.round(byStatus.reduce((n, r) => n + r.kg, 0) * 10) / 10,
      recoveredItems: recovered.reduce((n, r) => n + r.n, 0),
      recoveredKg: Math.round(recovered.reduce((n, r) => n + r.kg, 0) * 10) / 10,
      co2KgAvoidedEstimate: co2(recovered),
    },
    byStatus: byStatus.map((r) => ({ status: r._id, count: r.n })),
    byCategory: byCategory.map((r) => ({ category: r._id, label: CATEGORIES[r._id]?.label ?? r._id, count: r.n })),
    monthly: fill(months, monthly),
    note: "CO2 figures are indicative estimates, not measurements.",
  });
}

export async function platformAnalytics(req, res) {
  const months = lastMonths(6);
  const [users, items, byCategory, monthlyItems, monthlyPickups, pickupFunnel, recovered, facilities, listings, donations, drives, topRecyclers] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", n: { $sum: 1 } } }]),
    WasteItem.aggregate([{ $group: { _id: "$status", n: { $sum: 1 }, kg: { $sum: "$weightKg" } } }]),
    WasteItem.aggregate([{ $group: { _id: "$category", n: { $sum: 1 }, kg: { $sum: "$weightKg" } } }, { $sort: { n: -1 } }]),
    WasteItem.aggregate([{ $match: { createdAt: { $gte: since(6) } } }, { $group: { _id: monthKey, n: { $sum: 1 } } }]),
    Pickup.aggregate([{ $match: { createdAt: { $gte: since(6) } } }, { $group: { _id: monthKey, n: { $sum: 1 } } }]),
    Pickup.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    WasteItem.aggregate([{ $match: { status: { $in: RECOVERED } } }, { $group: { _id: "$category", n: { $sum: 1 }, kg: { $sum: "$weightKg" } } }]),
    Facility.aggregate([{ $group: { _id: "$verified", n: { $sum: 1 } } }]),
    Listing.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Donation.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
    Drive.aggregate([{ $group: { _id: "$status", n: { $sum: 1 }, kg: { $sum: { $ifNull: ["$actualWeightKg", 0] } } } }]),
    WasteItem.aggregate([
      { $match: { status: "processed" } },
      { $group: { _id: "$certificate.recycler", kg: { $sum: "$receivedWeightKg" }, n: { $sum: 1 } } },
      { $sort: { kg: -1 } }, { $limit: 5 },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "u" } },
      { $project: { _id: 0, name: { $arrayElemAt: ["$u.name", 0] }, kg: { $round: ["$kg", 1] }, n: 1 } },
    ]),
  ]);
  const count = (rows, k) => rows.find((r) => r._id === k)?.n ?? 0;
  res.json({
    users: users.map((u) => ({ role: u._id, count: u.n })),
    totals: {
      users: users.reduce((n, u) => n + u.n, 0),
      items: items.reduce((n, r) => n + r.n, 0),
      weightKg: Math.round(items.reduce((n, r) => n + r.kg, 0) * 10) / 10,
      recoveredKg: Math.round(recovered.reduce((n, r) => n + r.kg, 0) * 10) / 10,
      co2KgAvoidedEstimate: co2(recovered),
      verifiedFacilities: count(facilities, true),
      unverifiedFacilities: count(facilities, false),
      activeListings: count(listings, "active"),
      donationsReceived: count(donations, "received"),
      drivesCompleted: count(drives, "completed"),
    },
    itemsByStatus: items.map((r) => ({ status: r._id, count: r.n })),
    byCategory: byCategory.map((r) => ({ category: r._id, label: CATEGORIES[r._id]?.label ?? r._id, count: r.n, kg: Math.round(r.kg * 10) / 10 })),
    monthlyItems: fill(months, monthlyItems),
    monthlyPickups: fill(months, monthlyPickups),
    pickupFunnel: pickupFunnel.map((r) => ({ status: r._id, count: r.n })),
    topRecyclers,
    note: "CO2 figures are indicative estimates, not measurements.",
  });
}
