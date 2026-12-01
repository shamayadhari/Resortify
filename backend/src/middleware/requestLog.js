import crypto from "node:crypto";

import { env } from "../config/env.js";

/** One structured line per request with a request id the client can quote in a bug report. Never logs bodies or tokens. */
export function requestLog(req, res, next) {
  const id = crypto.randomUUID();
  const start = process.hrtime.bigint();
  res.setHeader("X-Request-Id", id);
  if (env.REQUEST_LOG === "true" && !env.isTest) {
    res.on("finish", () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      console.log(JSON.stringify({ t: new Date().toISOString(), id, m: req.method, p: req.path, s: res.statusCode, ms: Math.round(ms), u: req.user ? String(req.user._id) : undefined }));
    });
  }
  next();
}
