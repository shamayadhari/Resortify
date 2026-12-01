import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema(
  {
    actor: { type: ObjectId, ref: "User", index: true },
    action: { type: String, required: true, index: true },
    target: { kind: String, id: String },
    meta: mongoose.Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: { createdAt: "at", updatedAt: false }, toJSON: { versionKey: false } },
);

export const AuditLog = mongoose.models.AuditLog ?? mongoose.model("AuditLog", schema);
