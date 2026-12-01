import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const post = new mongoose.Schema(
  {
    author: { type: ObjectId, ref: "User", required: true, index: true },
    kind: { type: String, enum: ["tip", "question", "event"], default: "tip" },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    body: { type: String, required: true, trim: true, minlength: 3, maxlength: 2000 },
    likes: [{ type: ObjectId, ref: "User" }],
    likeCount: { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },
    reports: [{ type: ObjectId, ref: "User" }],
    status: { type: String, enum: ["visible", "hidden"], default: "visible", index: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
post.index({ status: 1, createdAt: -1 });
export const Post = mongoose.models.Post ?? mongoose.model("Post", post);

const comment = new mongoose.Schema(
  {
    post: { type: ObjectId, ref: "Post", required: true, index: true },
    author: { type: ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, minlength: 1, maxlength: 800 },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);
export const Comment = mongoose.models.Comment ?? mongoose.model("Comment", comment);
