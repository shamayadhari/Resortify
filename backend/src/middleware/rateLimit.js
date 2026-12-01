import { rateLimit } from "express-rate-limit";

import { env } from "../config/env.js";

/** Strict limiter for sign-up, sign-in, token and contact endpoints (not /auth/me). */
export const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: () => env.isTest && env.RATE_LIMIT_MAX >= 1000,
  handler: (req, res) =>
    res.status(429).json({
      error: { code: "RATE_LIMITED", message: "Too many attempts. Please wait a few minutes and try again.", details: {} },
    }),
});

const json429 = (req, res) =>
  res.status(429).json({ error: { code: "RATE_LIMITED", message: "You're going a little fast. Please wait a moment and try again.", details: {} } });
const skipInTest = () => env.isTest && env.RATE_LIMIT_MAX >= 1000;

/** Broad per-IP ceiling for the whole API. */
export const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: env.API_RATE_LIMIT, standardHeaders: "draft-7", legacyHeaders: false, skip: skipInTest, handler: json429 });
/** Tighter limit for requests that create things or upload files, keyed by signed-in user when there is one. */
export const writeLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, skip: skipInTest, handler: json429,
  keyGenerator: (req) => (req.headers.authorization ? `u:${req.headers.authorization.slice(-24)}` : req.ip),
  validate: { keyGeneratorIpFallback: false },
});
/** The assistant is cheap but still shouldn't be hammered. */
export const assistantLimiter = rateLimit({ windowMs: 60 * 1000, limit: 12, standardHeaders: "draft-7", legacyHeaders: false, skip: skipInTest, handler: json429 });
