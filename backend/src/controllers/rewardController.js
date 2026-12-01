import crypto from "node:crypto";

import { POINT_RULES } from "../lib/catalog.js";
import { pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Reward, RewardTxn, Redemption } from "../models/Reward.js";
import { User } from "../models/User.js";
import { audit } from "../services/audit.js";
import { notify } from "../services/notify.js";
import { badgesFor, levelFor } from "../services/rewards.js";
import { schemas } from "../utils/validation.js";

export async function myRewards(req, res) {
  const pg = paging(req.query, { defaultLimit: 10 });
  const user = await User.findById(req.user._id).select("points").lean();
  const [ledger, total, badges, redemptions] = await Promise.all([
    RewardTxn.find({ user: req.user._id }).sort({ at: -1 }).skip(pg.skip).limit(pg.limit).select("points reason at").lean(),
    RewardTxn.countDocuments({ user: req.user._id }),
    badgesFor(req.user._id),
    Redemption.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  res.json({ points: user.points, level: levelFor(user.points), badges, rules: POINT_RULES, ledger: pageResult(ledger, total, pg), redemptions });
}

export async function catalogList(req, res) {
  const f = req.user.role === "admin" && req.query.all === "true" ? {} : { active: true };
  res.json({ rewards: await Reward.find(f).sort({ cost: 1 }).lean() });
}

export async function redeem(req, res) {
  const { rewardId } = parse(schemas.redeem, req.body);
  const reward = await Reward.findOne({ _id: requireId(rewardId, "reward"), active: true });
  if (!reward) throw new HttpError(404, "NOT_FOUND", "That reward isn't available.");

  if (reward.stock !== undefined && reward.stock !== null) {
    const r = await Reward.findOneAndUpdate({ _id: reward._id, stock: { $gt: 0 } }, { $inc: { stock: -1 } });
    if (!r) throw new HttpError(409, "OUT_OF_STOCK", "That reward is out of stock.");
  }
  const paid = await User.findOneAndUpdate({ _id: req.user._id, points: { $gte: reward.cost } }, { $inc: { points: -reward.cost } }, { new: true });
  if (!paid) {
    if (reward.stock !== undefined && reward.stock !== null) await Reward.updateOne({ _id: reward._id }, { $inc: { stock: 1 } });
    throw new HttpError(400, "NOT_ENOUGH_POINTS", "You don't have enough points for that yet.");
  }
  await RewardTxn.create({ user: req.user._id, points: -reward.cost, reason: `Redeemed: ${reward.title}` });
  const redemption = await Redemption.create({
    user: req.user._id, reward: reward._id, title: reward.title, cost: reward.cost,
    code: `RWD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
  });
  const admins = await User.find({ role: "admin", status: "active" }).select("_id").lean();
  await Promise.all(admins.map((a) => notify(a._id, { type: "reward", title: `${req.user.name} redeemed ${reward.title}`, body: `Voucher ${redemption.code}. Hand it over, then mark it fulfilled.`, link: "/rewards" })));
  res.status(201).json({ redemption, points: paid.points });
}

/** Top citizens by points. Only a first name and initial are shown. */
export async function leaderboard(req, res) {
  const users = await User.find({ role: "citizen", status: "active", points: { $gt: 0 } }).sort({ points: -1 }).limit(10).select("name points").lean();
  res.json({
    leaders: users.map((u) => {
      const [first, ...rest] = u.name.split(" ");
      return { name: rest.length ? `${first} ${rest.at(-1)[0]}.` : first, points: u.points };
    }),
  });
}

export async function createReward(req, res) {
  const body = parse(schemas.reward, req.body);
  const r = await Reward.create(body);
  await audit(req, "reward.create", { kind: "Reward", id: String(r._id) });
  res.status(201).json({ reward: r });
}

export async function updateReward(req, res) {
  const body = parse(schemas.reward, req.body);
  const r = await Reward.findByIdAndUpdate(requireId(req.params.id, "reward"), body, { new: true });
  if (!r) throw new HttpError(404, "NOT_FOUND", "That reward doesn't exist.");
  await audit(req, "reward.update", { kind: "Reward", id: String(r._id) });
  res.json({ reward: r });
}

/** Vouchers people redeemed. The team hands the reward over, then marks it fulfilled here. */
export async function adminRedemptions(req, res) {
  const pg = paging(req.query);
  const f = {};
  if (typeof req.query.status === "string" && req.query.status) f.status = req.query.status;
  const [items, total] = await Promise.all([
    Redemption.find(f).sort({ status: 1, createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate("user", "name email phone address.city").lean(),
    Redemption.countDocuments(f),
  ]);
  res.json(pageResult(items, total, pg));
}

export async function fulfilRedemption(req, res) {
  const r = await Redemption.findOneAndUpdate({ _id: requireId(req.params.id, "redemption"), status: "issued" }, { status: "fulfilled" }, { new: true });
  if (!r) throw new HttpError(409, "ALREADY_HANDLED", "That voucher was already fulfilled or cancelled.");
  await audit(req, "redemption.fulfil", { kind: "Redemption", id: String(r._id) });
  await notify(r.user, { type: "reward", title: `Your reward is on its way: ${r.title}`, body: `Voucher ${r.code} was marked as fulfilled by the team.`, link: "/rewards" });
  res.json({ redemption: r });
}
