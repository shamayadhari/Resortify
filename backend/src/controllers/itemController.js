import { CATEGORIES, categoryPublic, CONDITION_LABELS, CONDITIONS, POINT_RULES } from "../lib/catalog.js";
import { classify } from "../lib/classify.js";
import { escapeRegex, pageResult, paging, requireId } from "../lib/http.js";
import { recommend } from "../lib/recommend.js";
import { HttpError, parse } from "../middleware/errors.js";
import { removeItemImages, saveItemImages } from "../middleware/uploadImages.js";
import { LifecycleEvent } from "../models/LifecycleEvent.js";
import { WasteItem } from "../models/WasteItem.js";
import { addEvent } from "../services/lifecycle.js";
import { award } from "../services/rewards.js";
import { localScrapRate } from "./priceController.js";
import { schemas } from "../utils/validation.js";

export function catalog(req, res) {
  res.set("Cache-Control", "public, max-age=3600");
  res.json({
    categories: categoryPublic(),
    conditions: CONDITIONS.map((key) => ({ key, label: CONDITION_LABELS[key] })),
  });
}

export function classifyText(req, res) {
  const { title, description } = parse(schemas.classify, req.body);
  const result = classify({ title, description });
  res.json({ classification: { ...result, label: CATEGORIES[result.category].label } });
}

async function ownItem(req, { editable = false } = {}) {
  const item = await WasteItem.findById(requireId(req.params.id));
  const isOwner = item && String(item.owner) === String(req.user._id);
  if (!item || !(isOwner || req.user.role === "admin")) throw new HttpError(404, "NOT_FOUND", "That item doesn't exist.");
  if (editable && item.status !== "reported") {
    throw new HttpError(409, "ITEM_LOCKED", "This item is already on its way, so it can't be changed.");
  }
  return item;
}

function withRecommendations(item, rate) {
  const plain = item.toJSON ? item.toJSON() : item;
  return { ...plain, recommendations: recommend(plain, { scrapRate: rate }) };
}

export async function createItem(req, res) {
  const body = parse(schemas.item, req.body);
  const files = req.files ?? [];
  const suggestion = classify({ title: body.title, description: body.description, fileNames: files.map((f) => f.originalname) });
  const chosen = body.category ?? suggestion.category;
  const urls = await saveItemImages(files, "item");

  const item = await WasteItem.create({
    owner: req.user._id,
    title: body.title,
    description: body.description,
    category: chosen,
    condition: body.condition,
    weightKg: body.weightKg,
    ageYears: body.ageYears,
    images: urls.map((url) => ({ url })),
    classification: { ...suggestion, confirmed: !!body.category && body.category === suggestion.category ? true : !!body.category },
    city: req.user.address?.city ?? "",
    pincode: req.user.address?.pincode ?? "",
  });
  await addEvent(item._id, { type: "reported", label: "Reported by owner", actor: req.user });
  await award(req.user._id, POINT_RULES.item_reported, "Reported an item", `item_reported:${item._id}`);
  if ((await WasteItem.countDocuments({ owner: req.user._id })) === 1) {
    await award(req.user._id, POINT_RULES.first_item_bonus, "First item bonus", `first_item:${req.user._id}`);
  }
  res.status(201).json({ item: withRecommendations(item, await localScrapRate(chosen, item.city)) });
}

export async function listItems(req, res) {
  const pg = paging(req.query);
  const filter = { owner: req.user._id };
  if (typeof req.query.status === "string" && req.query.status) filter.status = req.query.status;
  if (typeof req.query.category === "string" && req.query.category) filter.category = req.query.category;
  if (typeof req.query.q === "string" && req.query.q.trim()) filter.title = new RegExp(escapeRegex(req.query.q.trim().slice(0, 60)), "i");
  const [items, total] = await Promise.all([
    WasteItem.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).lean(),
    WasteItem.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, pg));
}

export async function getItem(req, res) {
  const item = await ownItem(req);
  const events = await LifecycleEvent.find({ item: item._id }).sort({ at: 1 }).lean();
  res.json({ item: withRecommendations(item, await localScrapRate(item.category, item.city)), events });
}

export async function updateItem(req, res) {
  const item = await ownItem(req, { editable: true });
  const patch = parse(schemas.itemUpdate, req.body);
  Object.assign(item, patch);
  if (patch.category) item.classification = { ...(item.classification?.toObject?.() ?? {}), confirmed: true };
  await item.save();
  res.json({ item: withRecommendations(item, await localScrapRate(item.category, item.city)) });
}

export async function addImages(req, res) {
  const item = await ownItem(req, { editable: true });
  const files = req.files ?? [];
  if (!files.length) throw new HttpError(400, "INVALID_FILE", "Choose at least one photo.");
  if (item.images.length + files.length > 4) throw new HttpError(400, "TOO_MANY_FILES", "An item can have up to 4 photos.");
  const urls = await saveItemImages(files, "item");
  item.images.push(...urls.map((url) => ({ url })));
  await item.save();
  res.json({ item });
}

export async function deleteItem(req, res) {
  const item = await ownItem(req, { editable: true });
  await removeItemImages(item.images.map((i) => i.url));
  await LifecycleEvent.deleteMany({ item: item._id });
  await item.deleteOne();
  res.json({ message: "Item removed." });
}
