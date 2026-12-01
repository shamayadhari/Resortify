// E-waste knowledge used by classification, recommendations, fair-price estimates and impact numbers.
// All money and CO2 figures are INDICATIVE planning estimates for India, not quotes. Dealers set the real rates.

export const CONDITIONS = ["working", "repairable", "not_working"];
export const CONDITION_LABELS = { working: "Working", repairable: "Needs repair", not_working: "Not working" };

/**
 * key -> label, typical weight (kg), scrap rate (INR/kg), resale base for a working item (INR),
 * CO2e avoided per kg when recycled or reused (kg), hazardous flag, keywords for the classifier,
 * and the main materials a recycler recovers.
 */
export const CATEGORIES = {
  mobile_phone: { label: "Mobile phone", weightKg: 0.2, scrapPerKg: 450, resaleBase: 3500, co2PerKg: 55, hazardous: true,
    keywords: ["phone", "mobile", "smartphone", "iphone", "android", "redmi", "samsung", "oneplus", "oppo", "vivo", "realme", "feature phone"],
    materials: ["Copper", "Gold traces", "Lithium battery", "Plastic"] },
  laptop: { label: "Laptop", weightKg: 2.2, scrapPerKg: 220, resaleBase: 12000, co2PerKg: 40, hazardous: true,
    keywords: ["laptop", "notebook", "macbook", "thinkpad", "chromebook", "ultrabook"],
    materials: ["Aluminium", "Copper", "Lithium battery", "Circuit boards"] },
  desktop_computer: { label: "Desktop computer", weightKg: 8, scrapPerKg: 60, resaleBase: 6000, co2PerKg: 30, hazardous: true,
    keywords: ["desktop", "cpu", "pc", "tower", "motherboard", "workstation", "all-in-one", "smps", "hard disk", "hdd", "ssd"],
    materials: ["Steel", "Copper", "Circuit boards", "Aluminium"] },
  tablet: { label: "Tablet", weightKg: 0.5, scrapPerKg: 300, resaleBase: 5000, co2PerKg: 45, hazardous: true,
    keywords: ["tablet", "ipad", "kindle", "e-reader", "ereader"],
    materials: ["Lithium battery", "Glass", "Aluminium"] },
  television: { label: "Television", weightKg: 12, scrapPerKg: 25, resaleBase: 5000, co2PerKg: 20, hazardous: true,
    keywords: ["tv", "television", "led tv", "lcd", "plasma", "crt", "smart tv"],
    materials: ["Glass", "Circuit boards", "Plastic", "Copper"] },
  monitor: { label: "Monitor", weightKg: 4.5, scrapPerKg: 30, resaleBase: 2500, co2PerKg: 20, hazardous: true,
    keywords: ["monitor", "display", "screen", "lcd monitor"],
    materials: ["Glass", "Plastic", "Circuit boards"] },
  large_appliance: { label: "Large appliance", weightKg: 35, scrapPerKg: 22, resaleBase: 7000, co2PerKg: 8, hazardous: true,
    keywords: ["fridge", "refrigerator", "washing machine", "air conditioner", "ac", "microwave", "oven", "dishwasher", "water heater", "geyser", "cooler"],
    materials: ["Steel", "Copper", "Aluminium", "Refrigerant (needs certified handling)"] },
  small_appliance: { label: "Small appliance", weightKg: 1.5, scrapPerKg: 35, resaleBase: 800, co2PerKg: 12, hazardous: false,
    keywords: ["mixer", "grinder", "iron", "kettle", "toaster", "fan", "heater", "vacuum", "hair dryer", "trimmer", "induction", "cooker", "blender"],
    materials: ["Copper", "Steel", "Plastic"] },
  printer: { label: "Printer / scanner", weightKg: 6, scrapPerKg: 30, resaleBase: 2000, co2PerKg: 15, hazardous: true,
    keywords: ["printer", "scanner", "xerox", "photocopier", "cartridge", "toner", "inkjet", "laserjet"],
    materials: ["Plastic", "Steel", "Circuit boards"] },
  network_device: { label: "Router / network device", weightKg: 0.6, scrapPerKg: 120, resaleBase: 600, co2PerKg: 30, hazardous: false,
    keywords: ["router", "modem", "switch", "wifi", "wi-fi", "access point", "set top box", "set-top", "dongle", "ethernet"],
    materials: ["Copper", "Circuit boards", "Plastic"] },
  battery: { label: "Battery / power bank", weightKg: 0.3, scrapPerKg: 90, resaleBase: 300, co2PerKg: 18, hazardous: true,
    keywords: ["battery", "batteries", "power bank", "powerbank", "inverter", "ups", "lithium", "li-ion", "lead acid", "cell"],
    materials: ["Lithium", "Lead", "Nickel", "Cobalt"] },
  cable_charger: { label: "Cables & chargers", weightKg: 0.2, scrapPerKg: 140, resaleBase: 150, co2PerKg: 25, hazardous: false,
    keywords: ["charger", "cable", "wire", "adapter", "adaptor", "usb", "hdmi", "extension", "cord", "earphone", "headphone"],
    materials: ["Copper", "PVC"] },
  audio_video: { label: "Audio / video equipment", weightKg: 3, scrapPerKg: 40, resaleBase: 1800, co2PerKg: 18, hazardous: false,
    keywords: ["speaker", "soundbar", "home theatre", "amplifier", "radio", "dvd", "player", "camera", "camcorder", "projector", "headset", "stereo"],
    materials: ["Copper", "Plastic", "Magnets"] },
  gaming_console: { label: "Gaming console", weightKg: 3, scrapPerKg: 100, resaleBase: 7000, co2PerKg: 30, hazardous: true,
    keywords: ["playstation", "ps4", "ps5", "xbox", "nintendo", "console", "joystick", "controller", "gamepad"],
    materials: ["Circuit boards", "Plastic", "Copper"] },
  wearable: { label: "Smartwatch / wearable", weightKg: 0.1, scrapPerKg: 500, resaleBase: 2000, co2PerKg: 55, hazardous: true,
    keywords: ["smartwatch", "smart watch", "fitness band", "fitbit", "wearable", "smart band", "airpods", "earbuds"],
    materials: ["Lithium battery", "Circuit boards"] },
  lighting: { label: "Lighting (LED / CFL)", weightKg: 0.2, scrapPerKg: 20, resaleBase: 100, co2PerKg: 6, hazardous: true,
    keywords: ["bulb", "led", "cfl", "tube light", "tubelight", "lamp", "light", "fluorescent", "led strip"],
    materials: ["Glass", "Aluminium", "Mercury (CFL, needs careful handling)"] },
  other_ewaste: { label: "Other electronics", weightKg: 1, scrapPerKg: 30, resaleBase: 300, co2PerKg: 10, hazardous: false, keywords: [], materials: ["Mixed metals", "Plastic"] },
};
export const CATEGORY_KEYS = Object.keys(CATEGORIES);

export function categoryPublic() {
  return CATEGORY_KEYS.map((key) => {
    const c = CATEGORIES[key];
    return { key, label: c.label, typicalWeightKg: c.weightKg, hazardous: c.hazardous, materials: c.materials };
  });
}

/** Multipliers applied to the resale base. */
export const CONDITION_RESALE_FACTOR = { working: 1, repairable: 0.35, not_working: 0.06 };

// ---- Lifecycle ----
export const ITEM_STATUSES = [
  "reported", // citizen created it
  "pickup_requested",
  "collected", // collector has it
  "delivered", // reached a recycler / facility
  "processed", // recycled, certificate issued
  "listed", // on the marketplace
  "donation_pending", // pledged to an NGO
  "sold",
  "donated",
  "cancelled",
];

export const PICKUP_STATUSES = ["requested", "accepted", "on_the_way", "collected", "delivered", "cancelled"];
// Allowed forward moves for the collection partner.
export const PICKUP_TRANSITIONS = {
  requested: ["accepted", "cancelled"],
  accepted: ["on_the_way", "collected", "cancelled"],
  on_the_way: ["collected", "cancelled"],
  collected: ["delivered"],
  delivered: [],
  cancelled: [],
};

// ---- Rewards ----
export const POINT_RULES = {
  item_reported: 5,
  pickup_completed: 20,
  per_kg_recycled: 4, // awarded on recycler certificate, capped per item
  item_donated: 30,
  item_sold: 15,
  post_created: 2,
  first_item_bonus: 25,
};
export const LEVELS = [
  { name: "Seedling", min: 0 },
  { name: "Sprout", min: 100 },
  { name: "Sapling", min: 300 },
  { name: "Grove", min: 800 },
  { name: "Forest", min: 2000 },
];
export const BADGES = [
  { key: "first_item", label: "First item", test: (s) => s.items >= 1 },
  { key: "five_items", label: "Five items", test: (s) => s.items >= 5 },
  { key: "recycler_10kg", label: "10 kg recycled", test: (s) => s.recycledKg >= 10 },
  { key: "donor", label: "Donor", test: (s) => s.donations >= 1 },
  { key: "voice", label: "Community voice", test: (s) => s.posts >= 3 },
];
