import mongoose from "mongoose";

import { CATEGORY_KEYS, CONDITIONS } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    seller: { type: ObjectId, ref: "User", required: true, index: true },
    item: { type: ObjectId, ref: "WasteItem" },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    category: { type: String, enum: CATEGORY_KEYS, required: true, index: true },
    condition: { type: String, enum: CONDITIONS, required: true },
    weightKg: { type: Number, min: 0.01, max: 5000, required: true },
    price: { type: Number, min: 0, max: 10_000_000, required: true },
    images: [{ _id: false, url: String }],
    city: { type: String, default: "", index: true },
    pincode: { type: String, default: "" },
    status: { type: String, enum: ["active", "reserved", "sold", "withdrawn"], default: "active", index: true },
    acceptedOffer: { type: ObjectId, ref: "Offer" },
    reference: { min: Number, max: Number }, // indicative fair range at listing time
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
schema.index({ title: "text", description: "text" });

export const Listing = mongoose.models.Listing ?? mongoose.model("Listing", schema);
