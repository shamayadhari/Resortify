import crypto from "node:crypto";
import mongoose from "mongoose";

import { CATEGORY_KEYS, CONDITIONS, ITEM_STATUSES } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;

export const newTrackingCode = () => `RSF-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

const schema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    category: { type: String, enum: CATEGORY_KEYS, required: true, index: true },
    condition: { type: String, enum: CONDITIONS, required: true },
    weightKg: { type: Number, min: 0.01, max: 500, required: true },
    ageYears: { type: Number, min: 0, max: 40, default: 0 },
    images: [{ _id: false, url: { type: String, required: true } }],
    classification: {
      category: String,
      confidence: Number,
      matched: [String],
      source: String,
      confirmed: { type: Boolean, default: false },
    },
    status: { type: String, enum: ITEM_STATUSES, default: "reported", index: true },
    trackingCode: { type: String, unique: true, default: newTrackingCode },
    city: { type: String, default: "", index: true },
    pincode: { type: String, default: "" },
    pickup: { type: ObjectId, ref: "Pickup" },
    listing: { type: ObjectId, ref: "Listing" },
    facility: { type: ObjectId, ref: "Facility" },
    // Weight is recorded three times so mismatches can be seen: owner estimate, collector scale, recycler intake.
    collectedWeightKg: Number,
    receivedWeightKg: Number,
    certificate: {
      id: String,
      issuedAt: Date,
      recycler: { type: ObjectId, ref: "User" },
      recoveredMaterials: [{ _id: false, material: String, kg: Number }],
    },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
schema.index({ owner: 1, createdAt: -1 });

export const WasteItem = mongoose.models.WasteItem ?? mongoose.model("WasteItem", schema);
