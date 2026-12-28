import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { errorHandler, notFound, ok } from "./lib/http.js";
import { createDevMailer } from "./lib/mailer.js";
import { setNotificationMailer } from "./lib/notify.js";
import { createLanguageService } from "./lib/language.js";
import { createSubtitleWorker } from "./lib/subtitleJobs.js";
import { createCaptionService } from "./lib/captions.js";
import { createCleanup } from "./lib/deletion.js";
import { createPreparation } from "./lib/preparation.js";
import { createStorage } from "./lib/storage.js";
import { createAiTutor } from "./lib/ai.js";
import { adminRouter } from "./routes/admin.js";
import { staffRouter } from "./routes/staff.js";
import { applicationsRouter } from "./routes/applications.js";
import { authRouter } from "./routes/auth.js";
import { createGoogleAuth } from "./lib/google.js";
import { catalogRouter } from "./routes/catalog.js";
import { announceSubmission, contentRouter } from "./routes/content.js";
import { moderationRouter } from "./routes/moderation.js";
import { reviewsRouter } from "./routes/reviews.js";
import { teamRouter } from "./routes/team.js";
import { learningRouter } from "./routes/learning.js";
import { mediaRouter } from "./routes/media.js";
import { asktutorRouter } from "./routes/asktutor.js";
import { analyticsRouter } from "./routes/analytics.js";
import { CSRF_COOKIE, CSRF_HEADER, allowedOrigins } from "./lib/auth.js";
import { visitorFromProxy } from "./lib/webProxy.js";
import { subtitlesRouter } from "./routes/subtitles.js";
import { accountRouter } from "./routes/account.js";
import { policyRouter } from "./routes/policy.js";
import { profileRouter } from "./routes/profile.js";

/** Builds the Express app. Everything is injected so tests can use their own config and mailer. */
export function createApp({ config, mailer = createDevMailer(), storage = createStorage(config), aiTutor = createAiTutor(config), languageService = createLanguageService(config), google = createGoogleAuth(config), logger = console, prepareFirst = config.NODE_ENV !== "test", prepareLimitMs = null } = {}) {
  const app = express();
  const background = config.NODE_ENV !== "test";
  const captions = createCaptionService({ config, storage, aiTutor, logger, background });
  // New subtitles are the source of the other caption languages, so those are filled next.
  const subtitleWorker = createSubtitleWorker({ storage, languageService, logger, background, onAttached: () => captions.kick() });
  const preparation = createPreparation({ subtitleWorker, captions, announce: announceSubmission, enabled: prepareFirst, limitMs: prepareLimitMs, logger });
  app.disable("x-powered-by");
  app.use(helmet());
  if (config.TRUST_PROXY) app.set("trust proxy", config.TRUST_PROXY);
  if (config.WEB_PROXY_KEY) app.use(visitorFromProxy(config.WEB_PROXY_KEY)); // the web app's /api/v1 proxy names the visitor
  app.use(cors({ origin: allowedOrigins(config), credentials: true, exposedHeaders: [CSRF_HEADER] }));
  app.use("/api/v1/profile/picture", express.json({ limit: "2mb" })); // pictures are the one larger body (M2-FE-5)
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  // Important notifications are also emailed (M9-FE-3). Set per request, so each app (tests make several) uses its own mailer.
  app.use((_req, _res, next) => {
    setNotificationMailer(mailer);
    next();
  });
  // Repeat the CSRF token so a frontend on another site can send it back (it cannot read this site's cookies).
  app.use((req, res, next) => {
    const token = req.cookies?.[CSRF_COOKIE];
    if (typeof token === "string" && token) res.set(CSRF_HEADER, token);
    next();
  });

  app.get("/api/v1/health", (_req, res) => ok(res, { status: "ok" }));

  // Brute-force protection on the credential endpoints (NFR-11/12). Account lockout adds to this.
  // Every open tab asks "who am I?" and renews its sign-in, and a classroom shares one address: those two get their own,
  // larger limit, so they never use up the attempts that people need to sign in.
  const SESSION_CHECKS = new Set(["/api/v1/auth/me", "/api/v1/auth/refresh"]);
  const isSessionCheck = (req) => SESSION_CHECKS.has(`${req.baseUrl}${req.path}`);
  const limiter = rateLimit({ windowMs: 15 * 60_000, limit: config.NODE_ENV === "test" ? 10_000 : 200, standardHeaders: true, legacyHeaders: false, skip: isSessionCheck });
  const sessionLimiter = rateLimit({ windowMs: 15 * 60_000, limit: config.NODE_ENV === "test" ? 100_000 : 3000, standardHeaders: true, legacyHeaders: false, skip: (req) => !isSessionCheck(req) });
  // Development mailbox: lets a local developer read the code or link that would have been emailed. It is opt-in
  // (DEV_MAILBOX=true), only in development or test, only without an email service, and only for requests from the
  // same machine. Anyone who could read it could verify or take over accounts, so it is never reachable otherwise.
  const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
  if (config.DEV_MAILBOX && !mailer.delivers && ["development", "test"].includes(config.NODE_ENV)) {
    app.get("/api/v1/dev/mailbox", limiter, (req, res, next) => {
      if (!LOOPBACK.has(req.socket.remoteAddress)) return next(); // looks like any unknown path (404)
      const to = String(req.query.email ?? "").trim().toLowerCase();
      ok(res, { messages: mailer.outbox.filter((m) => m.to === to).map(({ to: _to, ...m }) => ({ to, ...m })) });
    });
  }
  // Public catalog (no sign-in): its own, more generous limit, because every page view reads it.
  const publicLimiter = rateLimit({ windowMs: 15 * 60_000, limit: config.NODE_ENV === "test" ? 100_000 : 3000, standardHeaders: true, legacyHeaders: false });
  app.use("/api/v1/catalog", publicLimiter);
  app.use("/api/v1", catalogRouter());
  app.use("/api/v1/auth", limiter, sessionLimiter, authRouter({ config, mailer, google }));
  app.use("/api/v1/admin/staff", staffRouter({ config }));
  app.use("/api/v1/admin", adminRouter({ config }));
  app.use("/api/v1", profileRouter({ config }), learningRouter({ config }), policyRouter({ config }), mediaRouter({ config, storage }), asktutorRouter({ config, storage, aiTutor }), analyticsRouter({ config }), subtitlesRouter({ config, storage, aiTutor, languageService, subtitleWorker, captions }), accountRouter({ config, storage }), contentRouter({ config, storage, preparation, logger }), applicationsRouter({ config }), teamRouter({ config }), moderationRouter({ config }), reviewsRouter({ config }));

  app.use(notFound);
  app.use(errorHandler(logger));
  app.locals.mailer = mailer;
  app.locals.subtitleWorker = subtitleWorker;
  app.locals.captions = captions;
  app.locals.preparation = preparation;
  app.locals.cleanup = createCleanup({ storage, logger });
  return app;
}
