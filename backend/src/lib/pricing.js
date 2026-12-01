import { CATEGORIES, CONDITION_RESALE_FACTOR } from "./catalog.js";

const round = (n) => Math.max(0, Math.round(n / 10) * 10);

/** Age depreciation for resale: 15% a year, never below 20%. */
export function ageFactor(ageYears = 0) {
  return Math.max(0.2, Math.pow(0.85, Math.max(0, Number(ageYears) || 0)));
}

/**
 * Indicative fair-price ranges. `scrapRate` lets a caller pass the local market rate (INR/kg) computed from dealer rates.
 * Returns the reference ranges plus how they were produced, so the interface can show its working.
 */
export function estimate({ category, condition = "working", weightKg, ageYears = 0, scrapRate } = {}) {
  const c = CATEGORIES[category] ?? CATEGORIES.other_ewaste;
  const kg = Number(weightKg) > 0 ? Number(weightKg) : c.weightKg;
  const rate = Number(scrapRate) > 0 ? Number(scrapRate) : c.scrapPerKg;
  const scrapMid = kg * rate;
  const resaleMid = c.resaleBase * CONDITION_RESALE_FACTOR[condition] * ageFactor(ageYears);
  return {
    weightKg: kg,
    weightAssumed: !(Number(weightKg) > 0),
    scrap: { ratePerKg: rate, min: round(scrapMid * 0.85), max: round(scrapMid * 1.15) },
    resale: { min: round(resaleMid * 0.8), max: round(resaleMid * 1.2) },
    basis: {
      rateSource: Number(scrapRate) > 0 ? "local dealer average" : "Resortify default table",
      conditionFactor: CONDITION_RESALE_FACTOR[condition],
      ageFactor: Math.round(ageFactor(ageYears) * 100) / 100,
    },
    disclaimer: "Indicative range for planning. The final price is agreed between you and the buyer.",
  };
}

/** Compare an offered price against a reference range. */
export function fairness(price, range) {
  if (!range || !(range.max > 0)) return "unknown";
  if (price < range.min * 0.9) return "below";
  if (price > range.max * 1.1) return "above";
  return "fair";
}
