import { HttpError } from "../middleware/errors.js";

/** ?page=1&limit=20 with a hard cap, so no endpoint can be asked for the whole collection. */
export function paging(query, { defaultLimit = 20, maxLimit = 50 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function pageResult(items, total, { page, limit }) {
  return { items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

export function isObjectId(v) {
  return typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
}

export function requireId(v, what = "item") {
  if (!isObjectId(v)) throw new HttpError(404, "NOT_FOUND", `That ${what} doesn't exist.`);
  return v;
}

/** Escape user text before using it in a RegExp. */
export function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
