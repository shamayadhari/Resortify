import { Donation } from "../models/Donation.js";
import { Drive } from "../models/Drive.js";
import { Facility } from "../models/Facility.js";
import { Listing } from "../models/Listing.js";
import { NeedRequest } from "../models/NeedRequest.js";
import { Offer } from "../models/Offer.js";
import { PriceRate } from "../models/PriceRate.js";
import { Pickup } from "../models/Pickup.js";
import { Post } from "../models/Community.js";
import { Report } from "../models/Report.js";
import { Redemption } from "../models/Reward.js";
import { User } from "../models/User.js";
import { WasteItem } from "../models/WasteItem.js";

const group = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
const by = (Model, match, field = "status") => Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }]).then(group);

/** Small, role-specific numbers for the top of each dashboard. Lists load from their own endpoints. */
export async function summary(req, res) {
  const u = req.user;
  const uid = u._id;
  const out = { role: u.role, partnerVerified: u.partnerVerified };

  if (u.role === "citizen") {
    const [items, pickups, donations, listings] = await Promise.all([
      by(WasteItem, { owner: uid }), by(Pickup, { requester: uid }), by(Donation, { donor: uid }),
      Listing.countDocuments({ seller: uid, status: { $in: ["active", "reserved"] } }),
    ]);
    Object.assign(out, { items, pickups, donations, activeListings: listings, points: u.points });
  } else if (u.role === "collection_partner") {
    const city = u.address?.city;
    const open = u.partnerVerified
      ? await Pickup.countDocuments({ status: "requested", ...(city ? { "address.city": new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } : {}) })
      : 0;
    const [mine, drives] = await Promise.all([by(Pickup, { partner: uid }), by(Drive, { claimedBy: uid })]);
    Object.assign(out, { openPickups: open, pickups: mine, drives });
  } else if (u.role === "recycler") {
    const fac = await Facility.find({ owner: uid }).distinct("_id");
    const [incoming, received, processed, kg, drives] = await Promise.all([
      WasteItem.countDocuments({ facility: { $in: fac }, status: "delivered", receivedWeightKg: { $exists: false } }),
      WasteItem.countDocuments({ facility: { $in: fac }, status: "delivered", receivedWeightKg: { $exists: true } }),
      WasteItem.countDocuments({ facility: { $in: fac }, status: "processed" }),
      WasteItem.aggregate([{ $match: { facility: { $in: fac }, status: "processed" } }, { $group: { _id: null, kg: { $sum: "$receivedWeightKg" } } }]),
      by(Drive, { claimedBy: uid }),
    ]);
    Object.assign(out, { facilities: fac.length, incoming, received, processed, processedKg: Math.round((kg[0]?.kg ?? 0) * 10) / 10, drives });
  } else if (u.role === "scrap_dealer") {
    const [offers, rates, facilities, nearby] = await Promise.all([
      by(Offer, { bidder: uid }), PriceRate.countDocuments({ owner: uid }), Facility.countDocuments({ owner: uid }),
      Listing.countDocuments({ status: "active", seller: { $ne: uid }, ...(u.address?.city ? { city: u.address.city } : {}) }),
    ]);
    Object.assign(out, { offers, rates, facilities, listingsInCity: nearby });
  } else if (u.role === "ngo") {
    const [donations, needs] = await Promise.all([by(Donation, { ngo: uid }), NeedRequest.countDocuments({ ngo: uid, status: "open" })]);
    Object.assign(out, { donations, openNeeds: needs });
  } else if (u.role === "organization") {
    const [drives, pickups, items] = await Promise.all([by(Drive, { organization: uid }), by(Pickup, { requester: uid }), by(WasteItem, { owner: uid })]);
    Object.assign(out, { drives, pickups, items });
  } else if (u.role === "admin") {
    const [pendingPartners, unverifiedFacilities, reportedPosts, users, openReports, pendingRedemptions, stalePickups] = await Promise.all([
      User.countDocuments({ role: { $in: ["scrap_dealer", "recycler", "collection_partner", "ngo"] }, partnerVerified: false }),
      Facility.countDocuments({ verified: false }),
      Post.countDocuments({ "reports.0": { $exists: true }, status: "visible" }),
      User.estimatedDocumentCount(),
      Report.countDocuments({ status: { $in: ["open", "in_review"] } }),
      Redemption.countDocuments({ status: "issued" }),
      Pickup.countDocuments({ status: "requested", createdAt: { $lt: new Date(Date.now() - 3 * 86400000) } }),
    ]);
    Object.assign(out, { pendingPartners, unverifiedFacilities, reportedPosts, users, openReports, pendingRedemptions, stalePickups });
  }
  res.json(out);
}
