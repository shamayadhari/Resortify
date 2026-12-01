import compression from "compression";
import cors from "cors";
import express from "express";
import helmet from "helmet";

import { env } from "./config/env.js";
import { UPLOAD_DIR } from "./config/paths.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import { requestLog } from "./middleware/requestLog.js";
import { noSqlGuard } from "./middleware/sanitize.js";
import routes from "./routes/index.js";

/** Origins may contain a wildcard subdomain, e.g. https://*.lovable.app */
function originMatcher(list) {
  const exact = new Set(list.filter((o) => !o.includes("*")));
  const patterns = list
    .filter((o) => o.includes("*"))
    .map((o) => new RegExp("^" + o.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[a-z0-9-]+") + "$", "i"));
  return (origin) => exact.has(origin) || patterns.some((re) => re.test(origin));
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  // The interface runs on another origin and loads avatars from /uploads, so images must be cross-origin readable.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      // This server only sends JSON and images, so the page-level policy can be as strict as possible.
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], imgSrc: ["'self'"] } },
      hsts: env.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
    }),
  );

  const allowed = originMatcher(env.corsOrigins);
  app.use(
    cors({
      origin(origin, cb) {
        // No Origin header = curl, health checks, server-to-server.
        if (!origin || allowed(origin)) return cb(null, true);
        cb(new Error("CORS_NOT_ALLOWED"));
      },
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type"],
      maxAge: 86400,
    }),
  );

  app.use(compression());
  app.use(requestLog);
  app.use(express.json({ limit: "50kb" }));
  app.use(noSqlGuard);
  app.use("/uploads", express.static(UPLOAD_DIR, { index: false, dotfiles: "deny", maxAge: "7d", immutable: true, setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff") }));
  app.use("/api", apiLimiter, routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
