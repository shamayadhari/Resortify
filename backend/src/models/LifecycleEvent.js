import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    item: { type: ObjectId, ref: "WasteItem", required: true, index: true },
    type: { type: String, required: true }, // reported | pickup_requested | accepted | collected | delivered | processed | listed | sold | donated ...
    label: { type: String, required: true },
    note: { type: String, default: "", maxlength: 500 },
    actor: { type: ObjectId, ref: "User" },
    actorRole: String,
  },
  { timestamps: { createdAt: "at", updatedAt: false }, toJSON: { versionKey: false } },
);

export const LifecycleEvent = mongoose.models.LifecycleEvent ?? mongoose.model("LifecycleEvent", schema);
