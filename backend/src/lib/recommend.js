import { CATEGORIES } from "./catalog.js";
import { estimate } from "./pricing.js";

/**
 * "Next life" options for one item, best first. Rules, not machine learning: condition decides the route,
 * the catalog supplies value and impact estimates.
 */
export function recommend(item, { scrapRate } = {}) {
  const c = CATEGORIES[item.category] ?? CATEGORIES.other_ewaste;
  const price = estimate({
    category: item.category,
    condition: item.condition,
    weightKg: item.weightKg,
    ageYears: item.ageYears,
    scrapRate,
  });
  const kg = price.weightKg;
  const co2 = (factor) => Math.round(kg * c.co2PerKg * factor * 10) / 10;
  const out = [];

  if (item.condition === "working") {
    out.push({
      action: "sell",
      title: "Sell it on the marketplace",
      reason: "Working devices keep the most value, and reuse avoids the most emissions.",
      estimatedValue: price.resale,
      co2KgAvoided: co2(1),
    });
    out.push({
      action: "donate",
      title: "Donate it to an NGO",
      reason: "Schools and community groups often need working devices. Check an NGO's open needs.",
      estimatedValue: null,
      co2KgAvoided: co2(1),
    });
    out.push({ action: "recycle", title: "Recycle it", reason: "If you would rather not sell or donate.", estimatedValue: price.scrap, co2KgAvoided: co2(0.6) });
  } else if (item.condition === "repairable") {
    out.push({
      action: "repair",
      title: "Get it repaired first",
      reason: "A small repair can bring it back to resale value. Ask a local repair shop for a quote.",
      estimatedValue: price.resale,
      co2KgAvoided: co2(0.9),
    });
    out.push({ action: "sell", title: "Sell it for parts or as-is", reason: "Dealers buy repairable items for parts.", estimatedValue: price.resale, co2KgAvoided: co2(0.7) });
    out.push({ action: "recycle", title: "Recycle it", reason: "Certified recycling recovers the metals safely.", estimatedValue: price.scrap, co2KgAvoided: co2(0.6) });
  } else {
    out.push({ action: "recycle", title: "Send it to a certified recycler", reason: "It no longer works, so recovering the materials is the best next life.", estimatedValue: price.scrap, co2KgAvoided: co2(0.6) });
    out.push({ action: "sell", title: "Sell it to a scrap dealer", reason: "Dealers pay by weight for non-working items.", estimatedValue: price.scrap, co2KgAvoided: co2(0.5) });
  }

  const warnings = [];
  if (c.hazardous) warnings.push("Contains hazardous parts (batteries, lead, mercury or similar). Never put it in household trash or burn it.");
  if (item.category === "battery" || item.category === "mobile_phone" || item.category === "laptop") {
    warnings.push("If the battery is swollen or leaking, keep it away from heat and hand it only to a certified recycler.");
  }
  warnings.push("Wipe or factory-reset personal data before handing over any device that stores it.");
  return { options: out, warnings, materials: c.materials, price };
}
