import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: "User", required: true },
    type: { type: String, default: "info" },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, default: "", maxlength: 400 },
    link: { type: String, default: "" }, // an in-app path such as /pickups/<id>
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: "at", updatedAt: false }, toJSON: { versionKey: false } },
);
schema.index({ user: 1, read: 1, at: -1 });

export const Notification = mongoose.models.Notification ?? mongoose.model("Notification", schema);
