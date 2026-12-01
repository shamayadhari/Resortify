import mongoose from "mongoose";

import { CATEGORY_KEYS } from "../lib/catalog.js";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    ngo: { type: ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 600, default: "" },
    categories: [{ type: String, enum: CATEGORY_KEYS }],
    quantity: { type: Number, min: 1, max: 10000, default: 1 },
    city: { type: String, default: "", index: true },
    status: { type: String, enum: ["open", "closed"], default: "open", index: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

export const NeedRequest = mongoose.models.NeedRequest ?? mongoose.model("NeedRequest", schema);
