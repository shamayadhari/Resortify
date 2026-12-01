import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    listing: { type: ObjectId, ref: "Listing", required: true, index: true },
    bidder: { type: ObjectId, ref: "User", required: true, index: true },
    price: { type: Number, required: true, min: 0, max: 10_000_000 },
    message: { type: String, trim: true, maxlength: 300, default: "" },
    status: { type: String, enum: ["pending", "accepted", "rejected", "withdrawn"], default: "pending", index: true },
    fairness: { type: String, enum: ["below", "fair", "above", "unknown"], default: "unknown" },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

export const Offer = mongoose.models.Offer ?? mongoose.model("Offer", schema);
