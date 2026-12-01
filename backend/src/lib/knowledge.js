import { POINT_RULES } from "./catalog.js";

/**
 * Built-in answers for the in-app assistant. This is a searchable guide, not a language model:
 * it matches words in the question against these entries and says so. Keep entries short and factual.
 */
export const KB = [
  { id: "data-wipe", title: "Wiping personal data", keywords: ["data", "wipe", "reset", "privacy", "delete", "factory", "personal", "photos", "password"],
    answer: "Before handing over any phone, laptop, tablet or hard disk: back up what you need, sign out of your accounts (Apple ID, Google, Microsoft), then do a factory reset. For laptops and hard disks, choose the option that erases the whole drive. Remove SIM and memory cards.",
    actions: [{ label: "Report an item", to: "/items/new" }] },
  { id: "batteries", title: "Batteries and power banks", keywords: ["battery", "batteries", "swollen", "bulge", "leak", "power bank", "powerbank", "lithium", "fire", "hot"],
    answer: "Never throw batteries in household trash or burn them. If a battery is swollen, hot or leaking, stop using it, keep it away from heat and flammable things, place it in a non-metal container, and give it only to a certified recycler. Tape the terminals of loose lithium cells before storing them.",
    actions: [{ label: "Find a recycler", to: "/map" }] },
  { id: "pickup", title: "How pickups work", keywords: ["pickup", "pick up", "collect", "collector", "schedule", "door", "request", "daily", "weekly"],
    answer: "Report your items, then request a pickup with an address, date and time slot. A verified collector in your city accepts it, travels to you, weighs the items at your door and delivers them to a recycler. You can follow every step on the pickup page. For regular collection choose daily, weekly or monthly; the next pickup is created after each delivery.",
    actions: [{ label: "Request a pickup", to: "/pickups" }] },
  { id: "price", title: "Fair price and weight", keywords: ["price", "worth", "value", "rate", "sell", "money", "weight", "kg", "scrap", "fair", "cost", "paid"],
    answer: "Resortify shows an indicative range: resale value for working items (based on condition and age) and scrap value by weight for the rest. Local dealer rates replace the default table once at least two dealers in your city publish one. Collectors weigh items at pickup and the recycler weighs them again at intake, so mismatches are visible. The final price is always agreed between you and the buyer.",
    actions: [{ label: "Open the price guide", to: "/prices" }] },
  { id: "donate", title: "Donating devices", keywords: ["donate", "donation", "ngo", "school", "charity", "give", "free", "needs"],
    answer: "Working or repairable devices can go to a verified NGO. Open the donations page, check the NGO's current needs, and offer an item. The NGO accepts, you hand it over, and it is marked received. Items that no longer work should go to a recycler instead.",
    actions: [{ label: "Donate an item", to: "/donations" }] },
  { id: "tracking", title: "QR tracking", keywords: ["qr", "track", "tracking", "code", "lifecycle", "where", "status", "label", "certificate"],
    answer: "Every item has a tracking code and QR on its page. Anyone who scans it sees the item's journey (reported, collected, delivered, recycled) and the recycling certificate once issued. The public page never shows your name, address or phone number.",
    actions: [{ label: "My items", to: "/items" }] },
  { id: "points", title: "Reward points", keywords: ["points", "reward", "rewards", "level", "badge", "redeem", "earn", "voucher"],
    answer: `You earn points for real actions: ${POINT_RULES.item_reported} for reporting an item, ${POINT_RULES.pickup_completed} for a completed pickup, ${POINT_RULES.item_donated} for a received donation, ${POINT_RULES.item_sold} for a sold item, and ${POINT_RULES.per_kg_recycled} per kg recycled (up to 100 per item). Each action pays once. Spend points on rewards in the catalogue.`,
    actions: [{ label: "See rewards", to: "/rewards" }] },
  { id: "large", title: "Fridges, ACs and large appliances", keywords: ["fridge", "refrigerator", "ac", "air conditioner", "washing machine", "large", "appliance", "tv", "television", "crt"],
    answer: "Large appliances can contain refrigerants and heavy glass, so use a collector or recycler that lists 'Large appliance' or 'Television' as accepted. Don't dismantle them yourself. If it still works, selling or donating it is better than recycling.",
    actions: [{ label: "Find a recycler", to: "/map" }] },
  { id: "bulbs", title: "CFL, LED and tube lights", keywords: ["cfl", "bulb", "tube", "tubelight", "led", "lamp", "mercury", "light"],
    answer: "CFL and tube lights contain a little mercury. Don't crush them. Keep them in their box or wrap them and give them to a recycler that accepts lighting. LED bulbs are safer but still contain electronics, so recycle them too.",
    actions: [{ label: "Find a recycler", to: "/map" }] },
  { id: "recycler", title: "Choosing a recycler", keywords: ["recycler", "certified", "authorised", "authorized", "cpcb", "legal", "rules", "epr", "informal", "kabadiwala", "verified"],
    answer: "Prefer a recycler marked Verified on the map and look at its listed certifications. In India, e-waste is governed by the E-Waste (Management) Rules, 2022, which put responsibility on producers and require authorised handling. Check current requirements with the Central Pollution Control Board. Open burning and acid recovery by informal operators release toxic fumes.",
    actions: [{ label: "Open the map", to: "/map" }] },
  { id: "verify", title: "Partner verification", keywords: ["verify", "verification", "verified", "approve", "approval", "partner", "dealer", "register", "pending"],
    answer: "Dealers, recyclers, collectors and NGOs can sign in immediately, but they can take actions (accept pickups, receive items, post needs) only after an administrator verifies them. Add your city and PIN code in your profile and list your facility so the team can review it.",
    actions: [{ label: "Edit profile", to: "/profile" }] },
  { id: "drive", title: "Collection drives for organisations", keywords: ["drive", "bulk", "college", "company", "office", "organisation", "organization", "campaign", "csr", "report"],
    answer: "Businesses and colleges can create a collection drive with a date, address and expected weight. A collector or recycler claims it, and after completion records the actual weight and gets a drive certificate. You can open a summary report for your records.",
    actions: [{ label: "Plan a drive", to: "/drives" }] },
  { id: "account", title: "Account and password", keywords: ["password", "account", "login", "sign", "profile", "photo", "avatar", "forgot"],
    answer: "You can change your name, phone, address, photo and password from your profile. There is no email service yet, so a forgotten password can't be reset by email. Contact the team through the Contact page.",
    actions: [{ label: "Open profile", to: "/profile" }] },
];

const STOP = new Set(["the", "a", "an", "is", "are", "to", "of", "and", "or", "my", "i", "do", "how", "what", "can", "should", "in", "it", "for", "on", "with", "me", "this", "that", "where", "when"]);
const tokens = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((t) => t && !STOP.has(t));

export function answer(question) {
  const q = ` ${tokens(question).join(" ")} `;
  const scored = KB.map((e) => ({ e, score: e.keywords.reduce((n, k) => n + (q.includes(` ${k} `) || (k.length > 3 && q.includes(k)) ? (k.includes(" ") ? 2 : 1) : 0), 0) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return null;
  return scored.slice(0, 2).map((s) => s.e);
}
