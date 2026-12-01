/**
 * Blocks MongoDB operator injection ({"email": {"$gt": ""}}): any key starting with "$" or containing "." in the
 * body, query or params is rejected. Express 5 makes req.query read-only, so we inspect instead of rewriting.
 */
import { HttpError } from "./errors.js";

function bad(value, depth = 0) {
  if (depth > 8) return true;
  if (Array.isArray(value)) return value.some((v) => bad(v, depth + 1));
  if (value && typeof value === "object") {
    return Object.keys(value).some((k) => k.startsWith("$") || k.includes(".") || bad(value[k], depth + 1));
  }
  return false;
}

export function noSqlGuard(req, res, next) {
  if (bad(req.body) || bad(req.query) || bad(req.params)) {
    throw new HttpError(400, "INVALID_INPUT", "That request contains characters that aren't allowed.");
  }
  next();
}
