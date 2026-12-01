import mongoose from "mongoose";

import { PICKUP_STATUSES } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;
export const FREQUENCIES = ["once", "daily", "weekly", "monthly"];
export const SLOTS = ["morning", "afternoon", "evening"];

const schema = new mongoose.Schema(
  {
    requester: { type: ObjectId, ref: "User", required: true, index: true },
    items: [{ type: ObjectId, ref: "WasteItem" }],
    description: { type: String, trim: true, maxlength: 500, default: "" },
    address: {
      line1: { type: String, trim: true, required: true, maxlength: 160 },
      city: { type: String, trim: true, required: true, maxlength: 80, index: true },
      state: { type: String, trim: true, default: "", maxlength: 80 },
      pincode: { type: String, trim: true, required: true, index: true },
    },
    preferredDate: { type: Date, required: true },
    slot: { type: String, enum: SLOTS, default: "morning" },
    frequency: { type: String, enum: FREQUENCIES, default: "once" },
    estimatedWeightKg: { type: Number, min: 0, default: 0 },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    status: { type: String, enum: PICKUP_STATUSES, default: "requested", index: true },
    partner: { type: ObjectId, ref: "User", index: true },
    facility: { type: ObjectId, ref: "Facility" }, // where it was delivered
    verifiedWeightKg: Number, // measured by the collector at the door
    payoutInr: { type: Number, min: 0 }, // what the collector paid the citizen, if anything
    history: [
      {
        _id: false,
        status: String,
        at: { type: Date, default: Date.now },
        by: { type: ObjectId, ref: "User" },
        note: { type: String, default: "" },
      },
    ],
    // A recurring pickup creates the next one when it is delivered.
    recurringParent: { type: ObjectId, ref: "Pickup" },
    nextCreated: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
schema.index({ status: 1, "address.city": 1, preferredDate: 1 });

export const Pickup = mongoose.models.Pickup ?? mongoose.model("Pickup", schema);
