import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    donor: { type: ObjectId, ref: "User", required: true, index: true },
    ngo: { type: ObjectId, ref: "User", required: true, index: true },
    item: { type: ObjectId, ref: "WasteItem", required: true },
    need: { type: ObjectId, ref: "NeedRequest" },
    message: { type: String, trim: true, maxlength: 300, default: "" },
    status: { type: String, enum: ["pledged", "accepted", "rejected", "received", "cancelled"], default: "pledged", index: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

export const Donation = mongoose.models.Donation ?? mongoose.model("Donation", schema);
