import mongoose from "mongoose";

import { CATEGORY_KEYS } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;
export const FACILITY_TYPES = ["recycler", "scrap_dealer", "ngo", "collection_point"];

const schema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    type: { type: String, enum: FACILITY_TYPES, required: true, index: true },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    address: {
      line1: { type: String, trim: true, default: "" },
      city: { type: String, trim: true, default: "", index: true },
      state: { type: String, trim: true, default: "" },
      pincode: { type: String, trim: true, default: "" },
    },
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    phone: { type: String, default: "" },
    hours: { type: String, trim: true, maxlength: 120, default: "" },
    acceptedCategories: [{ type: String, enum: CATEGORY_KEYS }],
    certifications: [{ type: String, trim: true, maxlength: 80 }],
    // Set only by an administrator after checking the operator. Unverified places are shown as such.
    verified: { type: Boolean, default: false, index: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
schema.index({ location: "2dsphere" });

export const Facility = mongoose.models.Facility ?? mongoose.model("Facility", schema);
