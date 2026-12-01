import mongoose from "mongoose";

import { CATEGORY_KEYS } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;

// A bulk collection drive organised by a business or a college.
const schema = new mongoose.Schema(
  {
    organization: { type: ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 600, default: "" },
    date: { type: Date, required: true },
    address: {
      line1: { type: String, trim: true, required: true, maxlength: 160 },
      city: { type: String, trim: true, required: true, maxlength: 80, index: true },
      state: { type: String, trim: true, default: "" },
      pincode: { type: String, trim: true, default: "" },
    },
    expectedWeightKg: { type: Number, min: 0, default: 0 },
    categories: [{ type: String, enum: CATEGORY_KEYS }],
    status: { type: String, enum: ["open", "claimed", "completed", "cancelled"], default: "open", index: true },
    claimedBy: { type: ObjectId, ref: "User" },
    actualWeightKg: Number,
    itemCount: Number,
    certificateId: String,
    completedAt: Date,
    notes: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

export const Drive = mongoose.models.Drive ?? mongoose.model("Drive", schema);
