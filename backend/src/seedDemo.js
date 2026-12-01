// Fills a DEVELOPMENT database with realistic demo accounts and activity for every role, so every screen has something to show.
// Safe to run again: it removes the previous demo data (accounts whose email starts with "demo-") and recreates it.
// Usage (from backend/):  npm run seed:demo        (add demo data)
//                         npm run seed:demo:clean  (remove it again, nothing else is touched)
// Every demo account uses the password below. Never run this against a real, public database.
import crypto from "node:crypto";

import bcrypt from "bcryptjs";

import { connectDb, disconnectDb } from "./config/db.js";
import { env } from "./config/env.js";
import { classify } from "./lib/classify.js";
import "./models/index.js";
import { AuditLog } from "./models/AuditLog.js";
import { Comment, Post } from "./models/Community.js";
import { ContactMessage } from "./models/ContactMessage.js";
import { Donation } from "./models/Donation.js";
import { Drive } from "./models/Drive.js";
import { Facility } from "./models/Facility.js";
import { LifecycleEvent } from "./models/LifecycleEvent.js";
import { Listing } from "./models/Listing.js";
import { NeedRequest } from "./models/NeedRequest.js";
import { Notification } from "./models/Notification.js";
import { Offer } from "./models/Offer.js";
import { Pickup } from "./models/Pickup.js";
import { PriceRate } from "./models/PriceRate.js";
import { Report } from "./models/Report.js";
import { Redemption, Reward, RewardTxn } from "./models/Reward.js";
import { User } from "./models/User.js";
import { WasteItem } from "./models/WasteItem.js";
import { estimate, fairness } from "./lib/pricing.js";
import { award } from "./services/rewards.js";

if (env.isProd && process.env.ALLOW_DEMO_DATA !== "true") {
  console.error("Refusing to add demo accounts with a known password to a production database.");
  console.error("If you really mean it, set ALLOW_DEMO_DATA=true.");
  process.exit(1);
}

export const DEMO_PASSWORD = "DemoPass1";
const DAY = 86_400_000;
const ago = (days, hours = 0) => new Date(Date.now() - days * DAY - hours * 3_600_000);
const ahead = (days) => new Date(Date.now() + days * DAY);
// The demo city is where the demo accounts live. Set DEMO_CITY (for example DEMO_CITY=Pune) to change it.
const CITIES = {
  Gurugram: { state: "Haryana", pincode: "122001", lat: 28.4595, lng: 77.0266, areas: ["Sector 14", "Sector 29", "DLF Phase 3", "Udyog Vihar", "Sohna Road", "Golf Course Road"] },
  Delhi: { state: "Delhi", pincode: "110001", lat: 28.6139, lng: 77.209, areas: ["Connaught Place", "Lajpat Nagar", "Nehru Place", "Karol Bagh", "Dwarka", "Rohini"] },
  Pune: { state: "Maharashtra", pincode: "411001", lat: 18.5204, lng: 73.8567, areas: ["Kothrud", "Baner", "Hinjewadi", "Shivajinagar", "Hadapsar", "Wakad"] },
  Mumbai: { state: "Maharashtra", pincode: "400001", lat: 19.076, lng: 72.8777, areas: ["Andheri", "Bandra", "Powai", "Dadar", "Thane", "Navi Mumbai"] },
  Bengaluru: { state: "Karnataka", pincode: "560001", lat: 12.9716, lng: 77.5946, areas: ["Indiranagar", "Koramangala", "Whitefield", "Jayanagar", "Electronic City", "Hebbal"] },
  Hyderabad: { state: "Telangana", pincode: "500001", lat: 17.385, lng: 78.4867, areas: ["Banjara Hills", "Madhapur", "Gachibowli", "Secunderabad", "Kukatpally", "Ameerpet"] },
  Chennai: { state: "Tamil Nadu", pincode: "600001", lat: 13.0827, lng: 80.2707, areas: ["T Nagar", "Adyar", "Velachery", "Anna Nagar", "Guindy", "OMR"] },
  Kolkata: { state: "West Bengal", pincode: "700001", lat: 22.5726, lng: 88.3639, areas: ["Salt Lake", "Park Street", "Howrah", "New Town", "Behala", "Dum Dum"] },
  Jaipur: { state: "Rajasthan", pincode: "302001", lat: 26.9124, lng: 75.7873, areas: ["Malviya Nagar", "C Scheme", "Vaishali Nagar", "Mansarovar", "Jagatpura", "Bani Park"] },
};
const CITY_NAME = process.env.DEMO_CITY ?? "Gurugram";
if (!CITIES[CITY_NAME]) {
  console.error(`DEMO_CITY must be one of: ${Object.keys(CITIES).join(", ")}`);
  process.exit(1);
}
const PLACE = CITIES[CITY_NAME];
const A = PLACE.areas;
const HOME = { city: CITY_NAME, state: PLACE.state, pincode: PLACE.pincode };
const OTHER_CITIES = Object.keys(CITIES).filter((c) => c !== CITY_NAME);
const at = (dLat, dLng, c = PLACE) => [c.lat + dLat, c.lng + dLng];

await connectDb();
await Promise.all(Object.values((await import("mongoose")).default.models).map((m) => m.init())).catch(() => {});

// ---------- 1. Remove the previous demo data ----------
const old = await User.find({ email: /^demo-.*@example\.com$/ }).select("_id");
const oldIds = old.map((u) => u._id);
if (oldIds.length) {
  const items = await WasteItem.find({ owner: { $in: oldIds } }).distinct("_id");
  const posts = await Post.find({ author: { $in: oldIds } }).distinct("_id");
  const listings = await Listing.find({ seller: { $in: oldIds } }).distinct("_id");
  await Promise.all([
    LifecycleEvent.deleteMany({ item: { $in: items } }), WasteItem.deleteMany({ owner: { $in: oldIds } }),
    Pickup.deleteMany({ $or: [{ requester: { $in: oldIds } }, { partner: { $in: oldIds } }] }), Facility.deleteMany({ owner: { $in: oldIds } }),
    Offer.deleteMany({ $or: [{ bidder: { $in: oldIds } }, { listing: { $in: listings } }] }), Listing.deleteMany({ seller: { $in: oldIds } }),
    PriceRate.deleteMany({ owner: { $in: oldIds } }), NeedRequest.deleteMany({ ngo: { $in: oldIds } }),
    Donation.deleteMany({ $or: [{ donor: { $in: oldIds } }, { ngo: { $in: oldIds } }] }), Drive.deleteMany({ organization: { $in: oldIds } }),
    RewardTxn.deleteMany({ user: { $in: oldIds } }), Redemption.deleteMany({ user: { $in: oldIds } }),
    Comment.deleteMany({ $or: [{ author: { $in: oldIds } }, { post: { $in: posts } }] }), Post.deleteMany({ author: { $in: oldIds } }),
    Report.deleteMany({ reporter: { $in: oldIds } }), Notification.deleteMany({ user: { $in: oldIds } }), AuditLog.deleteMany({ actor: { $in: oldIds } }), ContactMessage.deleteMany({ email: /^demo-/ }),
    User.deleteMany({ _id: { $in: oldIds } }),
  ]);
  console.log(`Removed the previous demo data (${oldIds.length} accounts).`);
}

if (process.argv.includes("--clean")) {
  console.log(oldIds.length ? "Demo data removed. Real accounts and their data were not touched." : "There was no demo data to remove.");
  await disconnectDb();
  process.exit(0);
}

// ---------- 2. Accounts ----------
const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.BCRYPT_COST);
const mk = (key, name, role, extra = {}) =>
  User.create({
    name, email: `demo-${key}@example.com`, passwordHash, role, status: "active", partnerVerified: role === "admin" ? false : extra.verified ?? true,
    phone: extra.phone ?? "", address: { line1: extra.line1 ?? "", ...HOME }, createdAt: ago(extra.joined ?? 60), passwordChangedAt: new Date(),
  });

const admin = await mk("admin", "Demo Admin", "admin", { line1: "Resortify HQ, FC Road", phone: "9000000000" });
const asha = await mk("citizen", "Asha Kulkarni", "citizen", { line1: `12 Main Road, ${A[0]}`, phone: "9000000001", joined: 150 });
const rohan = await mk("citizen2", "Rohan Mehta", "citizen", { line1: `7 Park Road, ${A[1]}`, phone: "9000000002", joined: 90 });
const collector = await mk("collector", "Imran Sheikh", "collection_partner", { line1: `${A[3]} Market`, phone: "9000000003" });
const recycler = await mk("recycler", "GreenCycle Recyclers", "recycler", { line1: `Plot 14, ${A[2]}`, phone: "9000000004" });
const dealer1 = await mk("dealer", "Sharma Scrap & Electronics", "scrap_dealer", { line1: `${A[3]}`, phone: "9000000005" });
const dealer2 = await mk("dealer2", `${CITY_NAME} Metal Traders`, "scrap_dealer", { line1: `${A[4]}`, phone: "9000000006" });
const pendingDealer = await mk("dealer-pending", "Kumar Electronics (new)", "scrap_dealer", { verified: false, line1: `${A[4]} Road`, phone: "9000000007", joined: 2 });
const pendingCollector = await mk("collector-pending", "Sunil Pawar (new)", "collection_partner", { verified: false, line1: `${A[5]}`, phone: "9000000008", joined: 1 });
const ngo = await mk("ngo", "Digital Shiksha Foundation", "ngo", { line1: `${A[0]} Colony`, phone: "9000000009" });
const org = await mk("org", `${CITY_NAME} Institute of Technology`, "organization", { line1: `Campus Road, ${A[1]}`, phone: "9000000010" });

// ---------- 3. Facilities and dealer rates ----------
const fac = (owner, name, type, lat, lng, line1, extra = {}) =>
  Facility.create({ owner: owner._id, name, type, address: { line1, ...HOME }, location: { type: "Point", coordinates: [lng, lat] }, ...extra });
const ALL = ["mobile_phone", "laptop", "desktop_computer", "tablet", "television", "monitor", "printer", "battery", "cable_charger", "network_device"];
const greenCycle = await fac(recycler, `GreenCycle E-Waste ${CITY_NAME}`, "recycler", ...at(0.06, -0.05), `Plot 14, ${A[2]}`, {
  verified: true, phone: "9000000004", hours: "Mon-Sat 9am-6pm", certifications: ["State pollution board authorisation (demo)"], acceptedCategories: ALL,
  description: "Demo recycler. Dismantles and processes most household electronics.",
});
await fac(recycler, `GreenCycle Collection Point, ${A[0]}`, "collection_point", ...at(-0.02, -0.03), `Main Road, ${A[0]}`, { verified: false, hours: "Daily 10am-5pm", acceptedCategories: ["mobile_phone", "cable_charger", "battery"] });
await fac(dealer1, "Sharma Scrap & Electronics", "scrap_dealer", ...at(0.01, 0.02), `${A[3]} Market`, { verified: true, phone: "9000000005", hours: "Mon-Sat 10am-8pm", acceptedCategories: ["laptop", "mobile_phone", "battery", "cable_charger", "small_appliance"] });
await fac(dealer2, `${CITY_NAME} Metal Traders`, "scrap_dealer", ...at(-0.04, 0.03), `${A[4]} Chowk`, { verified: true, phone: "9000000006", hours: "Mon-Sat 9am-7pm", acceptedCategories: ["laptop", "desktop_computer", "television", "large_appliance", "battery"] });
await fac(ngo, "Digital Shiksha Hub", "ngo", ...at(0.02, -0.01), `${A[0]} Colony`, { verified: true, phone: "9000000009", hours: "Mon-Fri 11am-5pm", acceptedCategories: ["laptop", "tablet", "mobile_phone", "monitor"] });
await fac(collector, `${A[3]} Drop Point`, "collection_point", ...at(0.005, 0.01), `${A[3]} Market`, { verified: true, phone: "9000000003", hours: "Daily 8am-8pm", acceptedCategories: ["mobile_phone", "cable_charger", "battery", "small_appliance"] });
await fac(recycler, `E-Cycle Hub, ${A[5]}`, "recycler", ...at(-0.07, 0.04), `${A[5]} Industrial Area`, { verified: true, phone: "9000000004", hours: "Mon-Sat 10am-6pm", acceptedCategories: ["laptop", "mobile_phone", "battery", "television", "printer"], certifications: ["Demo authorisation"] });

// Other cities, so the map is never empty wherever you open it. Operators are the demo recycler, dealer and NGO accounts.
const otherFac = (c, owner, name, type, dLat, dLng, line1, extra = {}) =>
  Facility.create({ owner: owner._id, name, type, address: { line1, city: c, state: CITIES[c].state, pincode: CITIES[c].pincode }, location: { type: "Point", coordinates: [CITIES[c].lng + dLng, CITIES[c].lat + dLat] }, verified: true, phone: owner.phone, hours: "Mon-Sat 10am-6pm", description: "Demo data.", ...extra });
for (const c of OTHER_CITIES) {
  const P = CITIES[c];
  await otherFac(c, recycler, `${c} E-Waste Recyclers`, "recycler", 0.02, 0.015, `${P.areas[2]} Industrial Area`, { acceptedCategories: ALL, certifications: ["Demo authorisation"] });
  await otherFac(c, dealer1, `${c} Scrap & Reuse Centre`, "scrap_dealer", -0.015, 0.02, `${P.areas[0]} Market`, { acceptedCategories: ["laptop", "mobile_phone", "battery", "cable_charger"] });
  await otherFac(c, ngo, `${c} Tech for Schools Drop-off`, "ngo", 0.01, -0.02, `${P.areas[1]} Community Hall`, { acceptedCategories: ["laptop", "tablet", "mobile_phone"] });
}

const rates = (owner, table) => PriceRate.insertMany(Object.entries(table).map(([category, ratePerKg]) => ({ owner: owner._id, city: CITY_NAME, category, ratePerKg })));
await rates(dealer1, { laptop: 240, mobile_phone: 480, battery: 95, cable_charger: 150, television: 26 });
await rates(dealer2, { laptop: 260, mobile_phone: 500, battery: 100, cable_charger: 135, television: 30 });

// ---------- 4. Items, events, pickups ----------
const events = [];
const notifications = []; // [userId, type, title, body, link, daysAgo, read]
const ev = (item, type, label, actor, days, hours = 0, note = "") => events.push({ item: item._id, type, label, note, actor: actor._id, actorRole: actor.role, at: ago(days, hours) });
let n = 0;
async function item(owner, title, condition, weightKg, ageYears, days, status = "reported", extra = {}) {
  n += 1;
  const c = classify({ title });
  const doc = await WasteItem.create({
    owner: owner._id, title, condition, weightKg, ageYears, category: c.category, status, city: CITY_NAME, pincode: owner.address.pincode,
    classification: { ...c, confirmed: true }, createdAt: ago(days), updatedAt: ago(days), ...extra,
  });
  ev(doc, "reported", "Reported by owner", owner, days);
  await award(owner._id, 5, "Reported an item", `item_reported:${doc._id}`);
  return doc;
}
const hist = (...rows) => rows.map(([status, days, hours, by, note]) => ({ status, at: ago(days, hours), by: by._id, note: note ?? "" }));
const addr = (user) => ({ line1: user.address.line1, ...HOME });

await award(asha._id, 25, "First item bonus", `first_item:${asha._id}`);
await award(rohan._id, 25, "First item bonus", `first_item:${rohan._id}`);

// Older, finished items so the charts have history.
const OLD = [["Old Nokia and Samsung feature phones", "not_working", 0.4, 8, 140], ["Broken HP printer", "not_working", 6, 7, 110], ["Dead laptop battery pack", "not_working", 0.5, 4, 75], ["Old CRT television", "not_working", 14, 12, 40]];
for (const [title, cond, kg, age, days] of OLD) {
  const it = await item(asha, title, cond, kg, age, days, "processed", { facility: greenCycle._id, collectedWeightKg: kg, receivedWeightKg: kg });
  ev(it, "collected", "Collected", collector, days - 2); ev(it, "delivered", `Delivered to ${greenCycle.name}`, collector, days - 3); ev(it, "processed", "Recycled. Certificate issued", recycler, days - 5);
  await WasteItem.updateOne({ _id: it._id }, { certificate: { id: `RSF-CERT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`, issuedAt: ago(days - 5), recycler: recycler._id, recoveredMaterials: [{ material: "Mixed metals", kg: +(kg * 0.5).toFixed(2) }, { material: "Plastic", kg: +(kg * 0.3).toFixed(2) }] } });
  await award(asha._id, Math.min(100, Math.round(kg * 4)), "Item recycled responsibly", `item_recycled:${it._id}`);
}

// F: fully recycled desktop (public tracking page + certificate)
const desktop = await item(asha, "Old Intel desktop CPU tower", "not_working", 8, 9, 30, "processed", { facility: greenCycle._id, collectedWeightKg: 8.2, receivedWeightKg: 7.9 });
const pF = await Pickup.create({
  requester: asha._id, partner: collector._id, items: [desktop._id], address: addr(asha), preferredDate: ago(28), slot: "morning", status: "delivered",
  estimatedWeightKg: 8, verifiedWeightKg: 8.2, payoutInr: 380, facility: greenCycle._id, createdAt: ago(30),
  history: hist(["requested", 30, 0, asha, "Pickup requested"], ["accepted", 29, 2, collector, "Accepted by Imran Sheikh"], ["on_the_way", 28, 3, collector], ["collected", 28, 2, collector], ["delivered", 28, 0, collector, "Delivered to GreenCycle"]),
});
await WasteItem.updateOne({ _id: desktop._id }, { pickup: pF._id });
ev(desktop, "pickup_requested", "Pickup requested", asha, 30, 0); ev(desktop, "accepted", "Collector assigned", collector, 29, 2, collector.name);
ev(desktop, "collected", "Collected", collector, 28, 2, "Measured 8.2 kg at the door"); ev(desktop, "delivered", `Delivered to ${greenCycle.name}`, collector, 28, 0);
ev(desktop, "received", "Weighed at the facility", recycler, 27, 5, "7.9 kg"); ev(desktop, "processed", "Recycled. Certificate issued", recycler, 25);
await WasteItem.updateOne({ _id: desktop._id }, { certificate: { id: "RSF-CERT-DEMO0001", issuedAt: ago(25), recycler: recycler._id, recoveredMaterials: [{ material: "Steel", kg: 4.1 }, { material: "Copper", kg: 0.9 }, { material: "Aluminium", kg: 0.7 }, { material: "Circuit boards", kg: 0.6 }] } });
await award(asha._id, 20, "Pickup completed", `pickup_completed:${pF._id}`);
await award(asha._id, 32, "Item recycled responsibly", `item_recycled:${desktop._id}`);

// E: delivered, waiting to be weighed at the recycler (recycler desk > To weigh)
const monitor = await item(asha, "Dell 19-inch LCD monitor", "not_working", 4.5, 8, 4, "delivered", { facility: greenCycle._id, collectedWeightKg: 4.6 });
const pE = await Pickup.create({
  requester: asha._id, partner: collector._id, items: [monitor._id], address: addr(asha), preferredDate: ago(2), slot: "afternoon", status: "delivered", estimatedWeightKg: 4.5,
  verifiedWeightKg: 4.6, facility: greenCycle._id, createdAt: ago(4),
  history: hist(["requested", 4, 0, asha, "Pickup requested"], ["accepted", 3, 5, collector], ["on_the_way", 2, 4, collector], ["collected", 2, 3, collector], ["delivered", 1, 20, collector, "Delivered to GreenCycle"]),
});
await WasteItem.updateOne({ _id: monitor._id }, { pickup: pE._id });
ev(monitor, "pickup_requested", "Pickup requested", asha, 4); ev(monitor, "accepted", "Collector assigned", collector, 3, 5); ev(monitor, "collected", "Collected", collector, 2, 3); ev(monitor, "delivered", `Delivered to ${greenCycle.name}`, collector, 1, 20);
await award(asha._id, 20, "Pickup completed", `pickup_completed:${pE._id}`);

// E2: weighed, waiting to be processed (recycler desk > To process)
const printer = await item(asha, "Canon inkjet printer", "not_working", 5.5, 6, 6, "delivered", { facility: greenCycle._id, collectedWeightKg: 5.6, receivedWeightKg: 5.4 });
const pE2 = await Pickup.create({
  requester: asha._id, partner: collector._id, items: [printer._id], address: addr(asha), preferredDate: ago(4), slot: "morning", status: "delivered", estimatedWeightKg: 5.5,
  verifiedWeightKg: 5.6, facility: greenCycle._id, createdAt: ago(6),
  history: hist(["requested", 6, 0, asha], ["accepted", 5, 5, collector], ["collected", 4, 3, collector], ["delivered", 4, 1, collector]),
});
await WasteItem.updateOne({ _id: printer._id }, { pickup: pE2._id });
ev(printer, "collected", "Collected", collector, 4, 3); ev(printer, "delivered", `Delivered to ${greenCycle.name}`, collector, 4, 1); ev(printer, "received", "Weighed at the facility", recycler, 3, 4, "5.4 kg");
await award(asha._id, 20, "Pickup completed", `pickup_completed:${pE2._id}`);

// D: accepted by the collector (collector > My jobs)
const tablet = await item(asha, "Samsung Galaxy Tab A (screen dead)", "not_working", 0.5, 5, 2, "pickup_requested");
const pD = await Pickup.create({
  requester: asha._id, partner: collector._id, items: [tablet._id], address: addr(asha), preferredDate: ahead(1), slot: "morning", status: "accepted", estimatedWeightKg: 0.5, createdAt: ago(2),
  history: hist(["requested", 2, 0, asha, "Pickup requested"], ["accepted", 1, 6, collector, "Accepted by Imran Sheikh"]), notes: "Please call from the gate, the bell is broken.",
});
await WasteItem.updateOne({ _id: tablet._id }, { pickup: pD._id });
ev(tablet, "pickup_requested", "Pickup requested", asha, 2); ev(tablet, "accepted", "Collector assigned", collector, 1, 6, collector.name);

// C: open request (collector > Open near you)
const router = await item(asha, "Old TP-Link router and LAN cables", "not_working", 0.8, 7, 1, "pickup_requested");
const pC = await Pickup.create({
  requester: asha._id, items: [router._id], address: addr(asha), preferredDate: ahead(2), slot: "evening", status: "requested", estimatedWeightKg: 0.8, createdAt: ago(1),
  history: hist(["requested", 1, 0, asha, "Pickup requested"]),
});
await WasteItem.updateOne({ _id: router._id }, { pickup: pC._id });
ev(router, "pickup_requested", "Pickup requested", asha, 1);

// Recurring weekly pickup
await Pickup.create({
  requester: asha._id, description: "Weekly bag of old cables and chargers", address: addr(asha), preferredDate: ahead(5), slot: "morning", frequency: "weekly", estimatedWeightKg: 1,
  status: "requested", createdAt: ago(0, 6), history: hist(["requested", 0, 6, asha, "Weekly pickup requested"]),
});
// An open pickup from Rohan so the collector has more than one
const rohanBattery = await item(rohan, "Dead inverter battery", "not_working", 14, 5, 1, "pickup_requested");
const pR = await Pickup.create({
  requester: rohan._id, items: [rohanBattery._id], address: addr(rohan), preferredDate: ahead(3), slot: "afternoon", status: "requested", estimatedWeightKg: 14, createdAt: ago(1),
  history: hist(["requested", 1, 0, rohan, "Pickup requested"]),
});
await WasteItem.updateOne({ _id: rohanBattery._id }, { pickup: pR._id });
ev(rohanBattery, "pickup_requested", "Pickup requested", rohan, 1);

// Plain reported items
await item(asha, "Redmi Note 8 with cracked screen", "repairable", 0.2, 4, 3);
await item(asha, "Box of old phone chargers and cables", "not_working", 1.2, 6, 0);

// Walk-in: Rohan took this to the recycler himself (shows on the recycler desk > To weigh)
const walkIn = await item(rohan, "Spare laptop and a bag of chargers (walk-in)", "not_working", 3.1, 8, 1, "delivered", { facility: greenCycle._id });
ev(walkIn, "delivered", `Dropped off at ${greenCycle.name}`, rohan, 0, 6, "Brought in by the owner");
await notifications.push([recycler._id, "dropoff", `1 item(s) dropped off at ${greenCycle.name}`, `From ${rohan.name}. Weigh them on your recycling desk.`, "/recycler", 0.2, false]);

// A request nobody can take: no collector lives in that city, so it is stale and shows up on the admin's "All pickups" page
const faraway = OTHER_CITIES[0];
const staleItem = await item(rohan, "Old home theatre system", "not_working", 9, 10, 6, "pickup_requested");
const stale = await Pickup.create({
  requester: rohan._id, items: [staleItem._id], address: { line1: `5 Lake Road, ${CITIES[faraway].areas[1]}`, city: faraway, state: CITIES[faraway].state, pincode: CITIES[faraway].pincode },
  preferredDate: ago(2), slot: "morning", status: "requested", estimatedWeightKg: 9, createdAt: ago(5), history: hist(["requested", 5, 0, rohan, "Pickup requested"]),
});
await WasteItem.updateOne({ _id: staleItem._id }, { pickup: stale._id });
ev(staleItem, "pickup_requested", "Pickup requested", rohan, 5);

// ---------- 5. Marketplace ----------
async function list(owner, it, price, status = "active") {
  const e = estimate({ category: it.category, condition: it.condition, weightKg: it.weightKg, ageYears: it.ageYears });
  const range = it.condition === "not_working" ? e.scrap : e.resale;
  const l = await Listing.create({ seller: owner._id, item: it._id, title: it.title, description: "Demo listing.", category: it.category, condition: it.condition, weightKg: it.weightKg, price, city: CITY_NAME, pincode: owner.address.pincode, status, reference: range });
  await WasteItem.updateOne({ _id: it._id }, { listing: l._id, status: "listed" });
  ev(it, "listed", "Listed on the marketplace", owner, 2);
  return { l, range };
}
const laptop = await item(asha, "HP Pavilion laptop, 2 years old", "working", 2.3, 2, 5);
const { l: laptopListing, range } = await list(asha, laptop, 8500);
for (const [bidder, price, message] of [[dealer1, 8000, "Can collect today. Cash on pickup."], [dealer2, 5000, "Is the charger included?"], [rohan, 7600, ""]]) {
  await Offer.create({ listing: laptopListing._id, bidder: bidder._id, price, message, fairness: fairness(price, range), createdAt: ago(1) });
}
const rohanLaptop = await item(rohan, "Dell Latitude laptop (works fine)", "working", 2, 3, 6);
const { l: rohanListing } = await list(rohan, rohanLaptop, 9000);
const reservedOffer = await Offer.create({ listing: rohanListing._id, bidder: dealer2._id, price: 8400, message: "I can collect tomorrow.", status: "accepted", fairness: "fair", createdAt: ago(2) });
await Listing.updateOne({ _id: rohanListing._id }, { status: "reserved", acceptedOffer: reservedOffer._id });
ev(rohanLaptop, "offer_accepted", "Offer accepted", rohan, 2, 0, "Agreed price: ₹8400");
await notifications.push([dealer2._id, "offer", `Your offer on ${rohanLaptop.title} was accepted`, "Open the listing to see the seller's contact and arrange the handover.", `/marketplace/${rohanListing._id}`, 1.5, false]);
const rohanPhone = await item(rohan, "OnePlus 6T smartphone", "working", 0.19, 4, 12);
const { l: soldListing } = await list(rohan, rohanPhone, 6500);
const soldOffer = await Offer.create({ listing: soldListing._id, bidder: dealer1._id, price: 6200, status: "accepted", fairness: "fair", createdAt: ago(8) });
await Listing.updateOne({ _id: soldListing._id }, { status: "sold", acceptedOffer: soldOffer._id });
await WasteItem.updateOne({ _id: rohanPhone._id }, { status: "sold" });
ev(rohanPhone, "offer_accepted", "Offer accepted", rohan, 8, 0, "Agreed price: ₹6200"); ev(rohanPhone, "sold", "Sold", rohan, 7);
await award(rohan._id, 15, "Item sold for reuse", `item_sold:${soldListing._id}`);

// ---------- 6. NGO needs and donations ----------
const need1 = await NeedRequest.create({ ngo: ngo._id, title: "Laptops for a rural computer lab", description: "Working laptops (any brand) for a lab that serves 60 students.", categories: ["laptop"], quantity: 10, city: CITY_NAME });
await NeedRequest.create({ ngo: ngo._id, title: "Tablets for after-school learning", description: "Tablets that charge and have a working screen.", categories: ["tablet"], quantity: 20, city: CITY_NAME });
const pledged = await item(asha, "iPhone 6 (still works)", "working", 0.15, 8, 3, "donation_pending");
await Donation.create({ donor: asha._id, ngo: ngo._id, item: pledged._id, need: need1._id, message: "Happy to hand it over this weekend.", createdAt: ago(3) });
ev(pledged, "donation_pledged", `Donation offered to ${ngo.name}`, asha, 3);
const donated = await item(asha, "Lenovo Tab M8 tablet", "working", 0.4, 3, 20, "donated");
const don = await Donation.create({ donor: asha._id, ngo: ngo._id, item: donated._id, message: "For the children's library.", status: "received", createdAt: ago(18) });
ev(donated, "donation_pledged", `Donation offered to ${ngo.name}`, asha, 18); ev(donated, "donation_accepted", "Donation accepted", ngo, 17); ev(donated, "donated", "Received by the NGO", ngo, 15);
await award(asha._id, 30, "Donated an item", `item_donated:${don._id}`);

// ---------- 7. Drives ----------
const drive = (title, date, status, extra = {}) =>
  Drive.create({ organization: org._id, title, description: "Demo drive.", date, address: { line1: `Campus Road, ${A[1]}`, ...HOME }, status, categories: ["laptop", "monitor", "cable_charger"], ...extra });
await drive("Campus E-Waste Week", ahead(10), "open", { expectedWeightKg: 250 });
await drive("Hostel clean-out drive", ahead(3), "claimed", { expectedWeightKg: 120, claimedBy: collector._id });
await drive("Annual computer-lab clearance", ago(30), "completed", { expectedWeightKg: 300, claimedBy: recycler._id, actualWeightKg: 312.5, itemCount: 140, certificateId: "RSF-DRV-DEMO0001", completedAt: ago(29) });

// ---------- 8. Community ----------
const post = async (author, kind, title, body, days, likers = [], comments = []) => {
  const p = await Post.create({ author: author._id, kind, title, body, likes: likers.map((u) => u._id), likeCount: likers.length, commentCount: comments.length, createdAt: ago(days) });
  for (const [by, text] of comments) await Comment.create({ post: p._id, author: by._id, body: text, createdAt: ago(days - 0.1) });
  return p;
};
await post(asha, "tip", "Wipe your phone before you hand it over", "Back up what you need, sign out of Google or Apple, then do a factory reset. Remove the SIM and memory card too.", 6, [rohan, collector, org], [[rohan, "Good reminder. I forgot the memory card last time!"]]);
await post(rohan, "question", "Can I recycle a swollen power bank?", "Mine has puffed up a bit. Is it safe to keep until the pickup?", 4, [asha], [[recycler, "Keep it away from heat in a non-metal box and tell the collector. We handle these separately."], [asha, "Thanks for asking, I have one too."]]);
await post(org, "event", "E-Waste Week at PIT campus", "We're collecting old laptops, monitors and cables. Everyone is welcome.", 2, [asha, rohan, ngo, collector], []);
await post(collector, "tip", "How to pack items for pickup", "Put cables in a bag and keep screens upright. It makes weighing much quicker.", 9, [asha], []);
const spam = await post(rohan, "tip", "BUY CHEAP GADGETS HERE!!!", "Visit my shop for amazing deals, call now.", 1, [], []);
await Post.updateOne({ _id: spam._id }, { reports: [asha._id, org._id, ngo._id] });
await award(asha._id, 2, "Shared with the community", `post:demo-asha-1`);
await award(rohan._id, 2, "Shared with the community", `post:demo-rohan-1`);

// ---------- 9. Reports and the contact inbox (admin) ----------
await Report.create({ reporter: asha._id, reporterRole: "citizen", kind: "complaint", subject: "Collector hasn't called yet", message: "My tablet pickup was accepted yesterday but nobody has contacted me. I'm home all day tomorrow.", target: { kind: "pickup", id: pD._id, label: "Pickup (accepted)" }, createdAt: ago(0, 5) });
await Report.create({ reporter: recycler._id, reporterRole: "recycler", kind: "request", subject: `More collectors needed in ${A[2]}`, message: `We get many deliveries from ${A[0]} but very few from ${A[2]} and ${A[5]}. Could you onboard collectors there?`, status: "in_review", adminNote: "Looking at two applicants this week.", handledBy: admin._id, handledAt: ago(1), createdAt: ago(2) });
await Report.create({ reporter: dealer1._id, reporterRole: "scrap_dealer", kind: "problem", subject: "My rates don't show in the price table", message: "I published rates yesterday but the local average still shows the default.", status: "resolved", adminNote: "Thanks. The local average needs at least two dealers per category; dealer 2 has now published, so it shows.", handledBy: admin._id, handledAt: ago(1), createdAt: ago(3) });
await ContactMessage.create({ name: "Meera Joshi", email: "demo-meera@example.com", message: "Hello! Do you collect from housing societies? We have about 200 kg of old electronics.", createdAt: ago(1) });
await ContactMessage.create({ name: "Vikram Rao", email: "demo-vikram@example.com", message: "I run a repair shop and would like to be listed as a partner. How do I apply?", createdAt: ago(0, 8) });
await AuditLog.create({ actor: admin._id, action: "user.update", target: { kind: "User", id: String(dealer1._id) }, meta: { partnerVerified: true }, at: ago(60) });

// ---------- 10. Rewards catalogue ----------
if ((await Reward.countDocuments()) === 0) {
  await Reward.insertMany([
    { title: "Plant a tree in your name", description: "We fund a sapling with a partner nursery.", cost: 150 },
    { title: "Reusable cloth bag", description: "A cloth bag, collected at a partner drop point.", cost: 250, stock: 100 },
    { title: "Repair-cafe voucher", description: "A discount at a partner repair shop.", cost: 400, stock: 50 },
    { title: "Eco sticker pack", description: "A set of recycling-themed stickers.", cost: 40, stock: 200 },
  ]);
}
// Make sure these four rewards exist even if an older catalogue was already there.
for (const r of [
  { title: "Plant a tree in your name", description: "We fund a sapling with a partner nursery.", cost: 150 },
  { title: "Eco sticker pack", description: "A set of recycling-themed stickers.", cost: 40, stock: 200 },
]) await Reward.updateOne({ title: r.title }, { $setOnInsert: r }, { upsert: true });
// Asha has already redeemed one reward (handed over), and has one waiting for the admin to hand over.
const tree = await Reward.findOne({ title: "Plant a tree in your name" });
const stickers = await Reward.findOne({ title: "Eco sticker pack" });
for (const [rw, days, status] of [[tree, 12, "fulfilled"], [stickers, 1, "issued"]]) {
  if (!rw) continue;
  await RewardTxn.create({ user: asha._id, points: -rw.cost, reason: `Redeemed: ${rw.title}`, at: ago(days) });
  await User.updateOne({ _id: asha._id }, { $inc: { points: -rw.cost } });
  await Redemption.create({ user: asha._id, reward: rw._id, title: rw.title, cost: rw.cost, code: `RWD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`, status, createdAt: ago(days) });
}
if (stickers) notifications.push([admin._id, "reward", `${asha.name} redeemed ${stickers.title}`, "Hand it over, then mark it fulfilled.", "/rewards", 1, false]);
if (tree) notifications.push([asha._id, "reward", `Your reward is on its way: ${tree.title}`, "The team marked your voucher as handed over.", "/rewards", 10, true]);

// ---------- 11. Notifications (the bell) ----------
notifications.push(
  [asha._id, "pickup", `${collector.name} accepted your pickup`, "They'll be in touch. You can follow every step on the pickup page.", `/pickups/${pD._id}`, 1, false],
  [asha._id, "offer", `New offer: ₹8000 on ${laptop.title}`, "Within the fair range.", `/marketplace/${laptopListing._id}`, 1, false],
  [asha._id, "recycling", `"${desktop.title}" was recycled`, "Certificate RSF-CERT-DEMO0001 issued. Open the item to see what was recovered.", `/items/${desktop._id}`, 25, true],
  [asha._id, "donation", `${ngo.name} accepted your donation`, "Open Donations to see their address and phone, and arrange the handover.", "/donations", 17, true],
  [asha._id, "donation", "Your donation was received", `${ngo.name} confirmed the handover. You earned 30 points.`, "/rewards", 15, true],
  [rohan._id, "community", `${recycler.name} commented on "Can I recycle a swollen power bank?"`, "Keep it away from heat in a non-metal box and tell the collector.", "/community", 4, true],
  [collector._id, "pickup_open", `New pickup request in ${CITY_NAME}`, `${asha.address.line1}, ${CITY_NAME}`, `/pickups/${pC._id}`, 1, false],
  [collector._id, "pickup_open", `New pickup request in ${CITY_NAME}`, `${rohan.address.line1}, ${CITY_NAME}`, `/pickups/${pR._id}`, 1, false],
  [recycler._id, "verify", "Your account is verified", "You can now take actions: accept pickups, receive items, make offers and post needs.", "/dashboard", 60, true],
  [dealer1._id, "offer", `Your offer on ${rohanPhone.title} was accepted`, "Open the listing to see the seller's contact and arrange the handover.", `/marketplace/${soldListing._id}`, 8, true],
  [ngo._id, "donation", `${asha.name} offered you "${pledged.title}"`, "Happy to hand it over this weekend.", "/donations", 3, false],
  [org._id, "drive", `${collector.name} claimed "Hostel clean-out drive"`, "They will collect on the drive date.", "/drives", 1, false],
  [org._id, "drive", `"Annual computer-lab clearance" is complete`, "312.5 kg collected. Open Drives to see the report.", "/drives", 29, true],
  [admin._id, "report", "New complaint: Collector hasn't called yet", `From ${asha.name}`, "/admin/reports", 0.2, false],
  [admin._id, "report", `New request: More collectors needed in ${A[2]}`, `From ${recycler.name}`, "/admin/reports", 2, true],
  [pendingDealer._id, "info", "Your account is waiting for verification", "You can set up your profile and facilities meanwhile. Actions open once the team verifies you.", "/dashboard", 2, false],
  [pendingCollector._id, "info", "Your account is waiting for verification", "You can set up your profile meanwhile. Accepting pickups opens once the team verifies you.", "/dashboard", 1, false],
);
await Notification.insertMany(notifications.map(([user, type, title, body, link, days, read]) => ({ user, type, title, body, link, read, at: ago(days) })));

await LifecycleEvent.insertMany(events);

const points = await User.findOne({ _id: asha._id }).select("points");
console.log("\nDemo data is ready.\n");
console.log(`Demo city: ${CITY_NAME} (change with DEMO_CITY=...; options: ${Object.keys(CITIES).join(", ")})`);
console.log(`Facilities were also added in ${OTHER_CITIES.length} other cities so the map is never empty.\n`);
console.log(`All demo accounts use the password:  ${DEMO_PASSWORD}\n`);
const rows = [
  ["Admin", admin], ["Citizen (lots of activity, ~" + points.points + " points)", asha], ["Citizen #2", rohan], ["Collector", collector], ["Recycler", recycler], ["Scrap dealer", dealer1],
  ["Scrap dealer #2", dealer2], ["NGO", ngo], ["Organization", org], ["Unverified dealer (verify me as admin)", pendingDealer], ["Unverified collector (verify me as admin)", pendingCollector],
];
for (const [label, u] of rows) console.log(`  ${label.padEnd(44)} ${u.email}`);
console.log(`\nPublic tracking page example:  /track/${(await WasteItem.findById(desktop._id)).trackingCode}\n`);
await disconnectDb();
