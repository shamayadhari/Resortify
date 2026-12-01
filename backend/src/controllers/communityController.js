import { POINT_RULES } from "../lib/catalog.js";
import { pageResult, paging, requireId } from "../lib/http.js";
import { HttpError, parse } from "../middleware/errors.js";
import { Comment, Post } from "../models/Community.js";
import { notify } from "../services/notify.js";
import { award } from "../services/rewards.js";
import { schemas } from "../utils/validation.js";

const AUTHOR = { path: "author", select: "name avatarUrl role" };
const shape = (p, uid) => ({ ...p, liked: (p.likes ?? []).some((id) => String(id) === String(uid)), likes: undefined, reports: undefined });

export async function listPosts(req, res) {
  const pg = paging(req.query, { defaultLimit: 10 });
  const f = { status: "visible" };
  if (["tip", "question", "event"].includes(req.query.kind)) f.kind = req.query.kind;
  const [posts, total] = await Promise.all([
    Post.find(f).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate(AUTHOR).lean(),
    Post.countDocuments(f),
  ]);
  res.json(pageResult(posts.map((p) => shape(p, req.user._id)), total, pg));
}

export async function createPost(req, res) {
  const body = parse(schemas.post, req.body);
  const day = new Date(new Date().setHours(0, 0, 0, 0));
  const today = await Post.countDocuments({ author: req.user._id, createdAt: { $gte: day } });
  if (today >= 10) throw new HttpError(429, "RATE_LIMITED", "You've reached today's posting limit. Try again tomorrow.");
  const post = await Post.create({ ...body, author: req.user._id });
  if (today < 3) await award(req.user._id, POINT_RULES.post_created, "Shared with the community", `post:${post._id}`);
  res.status(201).json({ post: shape((await post.populate(AUTHOR)).toObject(), req.user._id) });
}

async function visiblePost(id) {
  const p = await Post.findOne({ _id: requireId(id, "post"), status: "visible" });
  if (!p) throw new HttpError(404, "NOT_FOUND", "That post doesn't exist.");
  return p;
}

export async function toggleLike(req, res) {
  const p = await visiblePost(req.params.id);
  const had = p.likes.some((id) => String(id) === String(req.user._id));
  const updated = await Post.findOneAndUpdate(
    { _id: p._id },
    had ? { $pull: { likes: req.user._id }, $inc: { likeCount: -1 } } : { $addToSet: { likes: req.user._id }, $inc: { likeCount: 1 } },
    { new: true },
  );
  res.json({ liked: !had, likeCount: Math.max(0, updated.likeCount) });
}

export async function deletePost(req, res) {
  const p = await Post.findById(requireId(req.params.id, "post"));
  if (!p || (String(p.author) !== String(req.user._id) && req.user.role !== "admin")) throw new HttpError(404, "NOT_FOUND", "That post doesn't exist.");
  await Comment.deleteMany({ post: p._id });
  await p.deleteOne();
  res.json({ message: "Post deleted." });
}

export async function reportPost(req, res) {
  const p = await visiblePost(req.params.id);
  await Post.updateOne({ _id: p._id }, { $addToSet: { reports: req.user._id } });
  res.json({ message: "Thanks. The team will take a look." });
}

export async function listComments(req, res) {
  const p = await visiblePost(req.params.id);
  res.json({ comments: await Comment.find({ post: p._id }).sort({ createdAt: 1 }).limit(100).populate(AUTHOR).lean() });
}

export async function addComment(req, res) {
  const { body } = parse(schemas.comment, req.body);
  const p = await visiblePost(req.params.id);
  const c = await Comment.create({ post: p._id, author: req.user._id, body });
  await Post.updateOne({ _id: p._id }, { $inc: { commentCount: 1 } });
  if (String(p.author) !== String(req.user._id)) await notify(p.author, { type: "community", title: `${req.user.name} commented on "${p.title}"`, body: body.slice(0, 120), link: "/community" });
  res.status(201).json({ comment: await c.populate(AUTHOR) });
}

export async function deleteComment(req, res) {
  const c = await Comment.findById(requireId(req.params.id, "comment"));
  if (!c || (String(c.author) !== String(req.user._id) && req.user.role !== "admin")) throw new HttpError(404, "NOT_FOUND", "That comment doesn't exist.");
  await c.deleteOne();
  await Post.updateOne({ _id: c.post }, { $inc: { commentCount: -1 } });
  res.json({ message: "Comment deleted." });
}
