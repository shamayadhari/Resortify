import mongoose from "mongoose";

import { CATEGORY_KEYS } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;

// A dealer's or recycler's published buying rate. Averages of these become the local market rate.
const schema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: "User", required: true },
    city: { type: String, default: "", index: true },
    category: { type: String, enum: CATEGORY_KEYS, required: true },
    ratePerKg: { type: Number, required: true, min: 0, max: 100000 },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
schema.index({ owner: 1, category: 1 }, { unique: true });

export const PriceRate = mongoose.models.PriceRate ?? mongoose.model("PriceRate", schema);
