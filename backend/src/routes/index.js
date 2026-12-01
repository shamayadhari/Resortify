import { Router } from "express";

import { dbState } from "../config/db.js";
import * as admin from "../controllers/adminController.js";
import * as analytics from "../controllers/analyticsController.js";
import * as assistant from "../controllers/assistantController.js";
import * as auth from "../controllers/authController.js";
import { sendContact } from "../controllers/contactController.js";
import * as community from "../controllers/communityController.js";
import * as dashboard from "../controllers/dashboardController.js";
import * as drives from "../controllers/driveController.js";
import * as facilities from "../controllers/facilityController.js";
import * as items from "../controllers/itemController.js";
import * as market from "../controllers/marketplaceController.js";
import * as notifications from "../controllers/notificationController.js";
import * as ngo from "../controllers/ngoController.js";
import * as pickups from "../controllers/pickupController.js";
import * as prices from "../controllers/priceController.js";
import * as recycler from "../controllers/recyclerController.js";
import * as rewards from "../controllers/rewardController.js";
import * as reports from "../controllers/reportController.js";
import { publicTrack } from "../controllers/trackController.js";
import * as users from "../controllers/userController.js";
import { requireAuth, requireRole, requireVerified } from "../middleware/auth.js";
import { assistantLimiter, sensitiveLimiter, writeLimiter } from "../middleware/rateLimit.js";
import { avatarUpload } from "../middleware/upload.js";
import { itemImagesUpload } from "../middleware/uploadImages.js";

const router = Router();
const A = requireAuth;
const only = requireRole;
const OWNERS = only("citizen", "organization");
const PARTNERS = ["scrap_dealer", "recycler", "collection_partner", "ngo"];

// ---- Health: /health is readiness (needs the database), /health/live only says the process is up ----
router.get("/health", (req, res) => {
  const db = dbState();
  res.status(db === "connected" ? 200 : 503).json({ ok: db === "connected", db });
});
router.get("/health/live", (req, res) => res.json({ ok: true }));

// ---- Phase 1: auth, profile, contact ----
router.post("/auth/register", sensitiveLimiter, auth.register);
router.post("/auth/login", sensitiveLimiter, auth.login);
router.get("/auth/me", A, auth.me);
router.patch("/users/me", A, users.updateMe);
router.post("/users/me/avatar", A, writeLimiter, avatarUpload, users.uploadAvatar);
router.patch("/users/me/password", A, users.changePassword);
router.post("/contact", sensitiveLimiter, sendContact);

// ---- Phase 2: reporting, classification, recommendations ----
router.get("/catalog", items.catalog);
router.post("/classify", A, items.classifyText);
router.post("/items", A, OWNERS, writeLimiter, itemImagesUpload, items.createItem);
router.get("/items", A, OWNERS, items.listItems);
router.get("/items/:id", A, items.getItem);
router.patch("/items/:id", A, OWNERS, items.updateItem);
router.post("/items/:id/images", A, OWNERS, writeLimiter, itemImagesUpload, items.addImages);
router.delete("/items/:id", A, OWNERS, items.deleteItem);

// ---- Phase 3: facilities, pickups ----
router.get("/facilities", facilities.listFacilities); // public: the map works before sign-in
router.get("/facilities/mine", A, facilities.myFacilities);
router.post("/facilities/:id/dropoff", A, OWNERS, writeLimiter, facilities.dropOff);
router.get("/facilities/:id", A, facilities.getFacility);
router.post("/facilities", A, only(...PARTNERS, "admin"), writeLimiter, facilities.createFacility);
router.put("/facilities/:id", A, only(...PARTNERS, "admin"), facilities.updateFacility);
router.delete("/facilities/:id", A, only(...PARTNERS, "admin"), facilities.deleteFacility);

router.post("/pickups", A, OWNERS, writeLimiter, pickups.createPickup);
router.get("/pickups", A, pickups.listPickups);
router.get("/pickups/:id", A, pickups.getPickup);
router.post("/pickups/:id/accept", A, only("collection_partner"), requireVerified, pickups.acceptPickup);
router.post("/pickups/:id/status", A, only("collection_partner", "admin"), requireVerified, pickups.updatePickupStatus);
router.post("/pickups/:id/release", A, only("collection_partner"), requireVerified, pickups.releasePickup);
router.post("/pickups/:id/cancel", A, OWNERS, pickups.cancelPickup);

// ---- Phase 4: marketplace, fair price, dealer and recycler tools ----
const TRADERS = only("citizen", "organization", "scrap_dealer", "recycler", "ngo", "collection_partner");
router.get("/marketplace", A, market.listListings);
router.get("/marketplace/offers/mine", A, market.myOffers);
router.get("/marketplace/:id", A, market.getListing);
router.post("/marketplace", A, only("citizen", "organization", "scrap_dealer", "recycler"), requireVerified, writeLimiter, market.createListing);
router.patch("/marketplace/:id", A, market.updateListing);
router.delete("/marketplace/:id", A, market.withdrawListing);
router.post("/marketplace/:id/offers", A, TRADERS, requireVerified, writeLimiter, market.makeOffer);
router.get("/marketplace/:id/offers", A, market.listOffers);
router.post("/marketplace/:id/complete", A, market.completeSale);
router.post("/offers/:id/respond", A, market.respondOffer);
router.post("/offers/:id/withdraw", A, market.withdrawOffer);

router.get("/prices/estimate", A, prices.estimatePrice);
router.get("/prices/market", A, prices.marketRates);
router.get("/prices/rates/mine", A, only("scrap_dealer", "recycler"), prices.myRates);
router.put("/prices/rates", A, only("scrap_dealer", "recycler"), requireVerified, prices.saveRates);

router.get("/recycler/items", A, only("recycler"), requireVerified, recycler.recyclerItems);
router.post("/recycler/items/:id/receive", A, only("recycler"), requireVerified, recycler.receiveItem);
router.post("/recycler/items/:id/process", A, only("recycler"), requireVerified, recycler.processItem);

// ---- Phase 5: QR tracking, NGO donations, organisation drives ----
router.get("/track/:code", publicTrack);

router.get("/ngos", A, ngo.listNgos);
router.get("/needs", A, ngo.listNeeds);
router.post("/needs", A, only("ngo"), requireVerified, writeLimiter, ngo.createNeed);
router.post("/needs/:id/close", A, only("ngo"), ngo.closeNeed);
router.post("/donations", A, OWNERS, writeLimiter, ngo.createDonation);
router.get("/donations", A, ngo.listDonations);
router.post("/donations/:id/respond", A, only("ngo"), requireVerified, ngo.respondDonation);
router.post("/donations/:id/receive", A, only("ngo"), requireVerified, ngo.receiveDonation);
router.post("/donations/:id/cancel", A, OWNERS, ngo.cancelDonation);

router.post("/drives", A, only("organization"), writeLimiter, drives.createDrive);
router.get("/drives", A, drives.listDrives);
router.post("/drives/:id/claim", A, only("collection_partner", "recycler"), requireVerified, drives.claimDrive);
router.post("/drives/:id/complete", A, only("collection_partner", "recycler"), requireVerified, drives.completeDrive);
router.post("/drives/:id/cancel", A, only("organization"), drives.cancelDrive);
router.get("/drives/:id/report", A, drives.driveReport);

// ---- Phase 6: rewards, community, assistant, analytics ----
router.get("/rewards/me", A, rewards.myRewards);
router.get("/rewards/catalog", A, rewards.catalogList);
router.get("/rewards/leaderboard", A, rewards.leaderboard);
router.post("/rewards/redeem", A, writeLimiter, rewards.redeem);
router.post("/rewards", A, only("admin"), rewards.createReward);
router.put("/rewards/:id", A, only("admin"), rewards.updateReward);

router.get("/community/posts", A, community.listPosts);
router.post("/community/posts", A, writeLimiter, community.createPost);
router.delete("/community/posts/:id", A, community.deletePost);
router.post("/community/posts/:id/like", A, community.toggleLike);
router.post("/community/posts/:id/report", A, community.reportPost);
router.get("/community/posts/:id/comments", A, community.listComments);
router.post("/community/posts/:id/comments", A, writeLimiter, community.addComment);
router.delete("/community/comments/:id", A, community.deleteComment);

router.get("/assistant/topics", A, assistant.topics);
router.post("/assistant/ask", A, assistantLimiter, assistant.ask);

router.get("/analytics/me", A, analytics.myImpact);
router.get("/analytics/platform", A, only("admin"), analytics.platformAnalytics);
router.get("/dashboard/summary", A, dashboard.summary);

// ---- Notifications (the bell) ----
router.get("/notifications", A, notifications.list);
router.get("/notifications/unread-count", A, notifications.unreadCount);
router.post("/notifications/read-all", A, notifications.markAllRead);
router.post("/notifications/:id/read", A, notifications.markRead);

// ---- Support: problems, complaints and requests sent to the team ----
router.post("/reports", A, writeLimiter, reports.createReport);
router.get("/reports/mine", A, reports.myReports);

// ---- Administration ----
router.get("/admin/reports", A, only("admin"), reports.adminReports);
router.patch("/admin/reports/:id", A, only("admin"), reports.updateReport);
router.get("/admin/users", A, only("admin"), admin.listUsers);
router.patch("/admin/users/:id", A, only("admin"), admin.updateUser);
router.get("/admin/facilities", A, only("admin"), facilities.adminFacilities);
router.post("/admin/facilities/:id/verify", A, only("admin"), facilities.verifyFacility);
router.get("/admin/contact", A, only("admin"), admin.listContact);
router.post("/admin/contact/:id/handled", A, only("admin"), admin.handleContact);
router.get("/admin/posts/reported", A, only("admin"), admin.reportedPosts);
router.post("/admin/posts/:id/status", A, only("admin"), admin.setPostStatus);
router.get("/admin/audit", A, only("admin"), admin.auditLog);
router.post("/admin/users/:id/reset-password", A, only("admin"), admin.resetPassword);
router.get("/admin/redemptions", A, only("admin"), rewards.adminRedemptions);
router.post("/admin/redemptions/:id/fulfil", A, only("admin"), rewards.fulfilRedemption);

export default router;
