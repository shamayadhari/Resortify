import { CATEGORIES, CATEGORY_KEYS } from "../lib/catalog.js";
import { estimate } from "../lib/pricing.js";
import { parse } from "../middleware/errors.js";
import { PriceRate } from "../models/PriceRate.js";
import { schemas } from "../utils/validation.js";

/** Average of dealer-published rates for this city and category, or undefined if fewer than 2 dealers published one. */
export async function localScrapRate(category, city) {
  if (!city) return undefined;
  const rows = await PriceRate.aggregate([
    { $match: { category, city } },
    { $group: { _id: null, avg: { $avg: "$ratePerKg" }, n: { $sum: 1 } } },
  ]);
  return rows[0]?.n >= 2 ? Math.round(rows[0].avg) : undefined;
}

export async function estimatePrice(req, res) {
  const category = CATEGORY_KEYS.includes(req.query.category) ? req.query.category : "other_ewaste";
  const condition = ["working", "repairable", "not_working"].includes(req.query.condition) ? req.query.condition : "working";
  const city = typeof req.query.city === "string" && req.query.city ? req.query.city : req.user.address?.city;
  const result = estimate({
    category,
    condition,
    weightKg: req.query.weightKg,
    ageYears: req.query.ageYears,
    scrapRate: await localScrapRate(category, city),
  });
  res.json({ category, condition, city: city ?? "", ...result });
}

/** Default rates next to the local dealer average, per category. */
export async function marketRates(req, res) {
  const city = typeof req.query.city === "string" && req.query.city ? req.query.city : req.user.address?.city ?? "";
  const rows = city
    ? await PriceRate.aggregate([{ $match: { city } }, { $group: { _id: "$category", avg: { $avg: "$ratePerKg" }, n: { $sum: 1 } } }])
    : [];
  const byCat = new Map(rows.map((r) => [r._id, r]));
  res.json({
    city,
    rates: CATEGORY_KEYS.map((key) => ({
      category: key,
      label: CATEGORIES[key].label,
      defaultPerKg: CATEGORIES[key].scrapPerKg,
      localAveragePerKg: byCat.get(key)?.n >= 2 ? Math.round(byCat.get(key).avg) : null,
      dealers: byCat.get(key)?.n ?? 0,
    })),
  });
}

export async function myRates(req, res) {
  res.json({ rates: await PriceRate.find({ owner: req.user._id }).sort({ category: 1 }).lean() });
}

export async function saveRates(req, res) {
  const { rates } = parse(schemas.rates, req.body);
  const city = req.user.address?.city ?? "";
  await PriceRate.bulkWrite(
    rates.map((r) => ({
      updateOne: { filter: { owner: req.user._id, category: r.category }, update: { $set: { ratePerKg: r.ratePerKg, city } }, upsert: true },
    })),
  );
  res.json({ rates: await PriceRate.find({ owner: req.user._id }).sort({ category: 1 }).lean() });
}
