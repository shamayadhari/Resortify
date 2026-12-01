import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const ledger = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true, index: true },
    points: { type: Number, required: true }, // negative when redeemed
    reason: { type: String, required: true },
    // Makes an award idempotent: the same reason for the same thing can only pay out once.
    key: { type: String, unique: true, sparse: true },
  },
  { timestamps: { createdAt: "at", updatedAt: false }, toJSON: { versionKey: false } },
);
export const RewardTxn = mongoose.models.RewardTxn ?? mongoose.model("RewardTxn", ledger);

const catalog = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    cost: { type: Number, required: true, min: 1, max: 1_000_000 },
    stock: { type: Number, min: 0 }, // undefined = unlimited
    active: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
export const Reward = mongoose.models.Reward ?? mongoose.model("Reward", catalog);

const redemption = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true, index: true },
    reward: { type: ObjectId, ref: "Reward", required: true },
    title: String,
    cost: Number,
    code: { type: String, unique: true },
    status: { type: String, enum: ["issued", "fulfilled", "cancelled"], default: "issued" },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
export const Redemption = mongoose.models.Redemption ?? mongoose.model("Redemption", redemption);
