import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;
export const REPORT_KINDS = ["problem", "complaint", "request", "other"];
export const TARGET_KINDS = ["pickup", "item", "listing", "donation", "user"];
export const REPORT_STATUSES = ["open", "in_review", "resolved", "dismissed"];

// A problem, complaint or request sent to the Resortify team. Optionally points at one thing on the platform.
const schema = new mongoose.Schema(
  {
    reporter: { type: ObjectId, ref: "User", required: true, index: true },
    reporterRole: String,
    kind: { type: String, enum: REPORT_KINDS, default: "problem" },
    target: { kind: { type: String, enum: TARGET_KINDS }, id: { type: ObjectId }, label: { type: String, maxlength: 120 } },
    subject: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    message: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
    status: { type: String, enum: REPORT_STATUSES, default: "open", index: true },
    adminNote: { type: String, trim: true, maxlength: 1000, default: "" },
    handledBy: { type: ObjectId, ref: "User" },
    handledAt: Date,
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
schema.index({ status: 1, createdAt: -1 });

export const Report = mongoose.models.Report ?? mongoose.model("Report", schema);
