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
  // Development mailbox: lets a local developer read the code or link that would have been emailed. It exists only
  // when no email service is configured and never in production.
  if (!mailer.delivers && config.NODE_ENV !== "production") {
    app.get("/api/v1/dev/mailbox", limiter, (req, res) => {
      const to = String(req.query.email ?? "").trim().toLowerCase();
      ok(res, { messages: mailer.outbox.filter((m) => m.to === to).map(({ to: _to, ...m }) => ({ to, ...m })) });
    });
  }
  app.use("/api/v1/auth", limiter, authRouter({ config, mailer }));
  app.use("/api/v1/admin", adminRouter({ config }));
  app.use("/api/v1", profileRouter({ config }), contentRouter({ config }), applicationsRouter({ config }));

  app.use(notFound);
  app.use(errorHandler(logger));
  app.locals.mailer = mailer;
  return app;
}
