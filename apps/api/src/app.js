import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { errorHandler, notFound, ok } from "./lib/http.js";
import { createDevMailer } from "./lib/mailer.js";
import { adminRouter } from "./routes/admin.js";
import { applicationsRouter } from "./routes/applications.js";
import { authRouter } from "./routes/auth.js";
import { contentRouter } from "./routes/content.js";
import { profileRouter } from "./routes/profile.js";

/** Builds the Express app. Everything is injected so tests can use their own config and mailer. */
export function createApp({ config, mailer = createDevMailer(), logger = console } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  app.use("/api/v1/profile/picture", express.json({ limit: "2mb" })); // pictures are the one larger body (M2-FE-5)
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/api/v1/health", (_req, res) => ok(res, { status: "ok" }));

  // Brute-force protection on the credential endpoints (NFR-11/12). Account lockout adds to this.
  const limiter = rateLimit({ windowMs: 15 * 60_000, limit: config.NODE_ENV === "test" ? 10_000 : 200, standardHeaders: true, legacyHeaders: false });
  app.use("/api/v1/auth", limiter, authRouter({ config, mailer }));
  app.use("/api/v1/admin", adminRouter({ config }));
  app.use("/api/v1", profileRouter({ config }), contentRouter({ config }), applicationsRouter({ config }));

  app.use(notFound);
  app.use(errorHandler(logger));
  app.locals.mailer = mailer;
  return app;
}
