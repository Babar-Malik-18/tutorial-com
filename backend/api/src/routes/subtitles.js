import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { Content, SubtitleJob, TranslationRun, Upload } from "../models/index.js";
import { sourceTrack, tracksFor } from "../lib/captions.js";
import { translateCues } from "../lib/translate.js";
import { takeQuota } from "../lib/quota.js";
import { SPOKEN_LANGUAGES } from "../lib/subtitleJobs.js";
import { ApiError } from "../lib/errors.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { handler, ok, parse } from "../lib/http.js";
import { formatVtt, parseVtt } from "../lib/vtt.js";
import { LANGUAGES } from "../lib/replyLanguage.js";
import { requireAccess, uploadView } from "./media.js";

/**
 * Subtitle translation (M7-FE-3). A Tutor translates one of their own uploaded WebVTT tracks into another supported language
 * through the configured AI service. The cue timings are kept; only the text is translated. The result is a new subtitle upload
 * the Tutor attaches like any other track, so it goes through the normal Checker and Admin review before students see it.
 * Translating once per track, not per viewer, keeps the AI cost bounded. Note: D10 places translation in the Flask language
 * service (CON-4); until that service exists it runs here behind the same AI adapter (recorded in DEV_STATUS open questions).
 */
export const TRANSLATE_MAX_CUES = 2000;
const TRANSLATE_DEADLINE_MS = 5 * 60_000;
const TRANSLATED_MAX_BYTES = 2 * 1024 * 1024; // UTF-8 text in Hindi, Bengali or Chinese is larger than the English source

const body = z.object({ language: z.enum(Object.keys(LANGUAGES), "Choose a supported subtitle language.") });

const generateBody = z.object({ language: z.enum([...SPOKEN_LANGUAGES, "auto"], "Choose the spoken language, or automatic detection.").default("auto") });
const isId = (v) => /^[a-f0-9]{24}$/.test(String(v));

const captionQuery = z.object({ language: z.enum(SPOKEN_LANGUAGES, "Choose a supported caption language."), lessonId: z.string().max(100).optional(), saved: z.enum(["1"]).optional() });

export function subtitlesRouter({ config, storage, aiTutor, languageService, subtitleWorker, captions }) {
  const router = Router();
  const running = new Set(); // one translation at a time per Tutor (this server instance)
  const perDay = rateLimit({
    windowMs: 24 * 60 * 60_000,
    limit: config.TRANSLATE_PER_DAY,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    handler: (_req, res) => res.status(429).json({ success: false, error: { code: "RATE_LIMITED", message: "You have reached today's translation limit. Try again tomorrow." } }),
  });

  router.post(
    "/uploads/subtitle/:uploadId/translate",
    authenticate(config),
    requireRole("tutor"),
    requireCsrf,
    handler(async (req, res, next) => {
      const { language } = parse(body, req.body);
      const valid = /^[a-f0-9]{24}$/.test(req.params.uploadId);
      const source = valid ? await Upload.findOne({ _id: req.params.uploadId, ownerId: req.user._id, kind: "subtitle" }) : null;
      if (!source) throw new ApiError(404, "NOT_FOUND", "That subtitle file could not be found.");
      if (source.language === language) throw new ApiError(400, "VALIDATION_ERROR", "Choose a language different from the original subtitles.");
      // The same track in the same language was translated before: hand that back instead of paying for it again.
      const existing = await Upload.findOne({ ownerId: req.user._id, kind: "subtitle", sourceUploadId: source._id, language });
      if (existing) return ok(res, { ...uploadView(existing), translatedFrom: existing.translatedFrom, reused: true });
      if (!aiTutor.configured) throw new ApiError(503, "AI_UNAVAILABLE", "Translation is not set up on this server: no AI service key is configured.");
      req.translation = { source, language };
      next();
    }),
    perDay, // before the file is read, and only for requests that would reach the AI service
    handler(async (req, res) => {
      const userId = String(req.user._id);
      if (running.has(userId)) throw new ApiError(429, "RATE_LIMITED", "A translation of yours is already running. Wait for it to finish.");
      running.add(userId);
      try {
        const { source, language } = req.translation;
        const chunks = [];
        for await (const chunk of storage.read(source.storageKey)) chunks.push(chunk);
        const cues = parseVtt(Buffer.concat(chunks).toString("utf8"));
        if (!cues.length) throw new ApiError(400, "INVALID_FILE", "That subtitle file has no readable cues to translate.");
        if (cues.length > TRANSLATE_MAX_CUES) throw new ApiError(400, "INVALID_FILE", `Subtitles with more than ${TRANSLATE_MAX_CUES} cues cannot be translated in one go.`);

        // The daily budget is in subtitle lines (each batch is one AI call) and is charged before the AI is called, so failed
        // or abandoned attempts count too.
        const since = new Date(Date.now() - 24 * 60 * 60_000);
        const [used] = await TranslationRun.aggregate([{ $match: { userId: req.user._id, createdAt: { $gte: since } } }, { $group: { _id: null, cues: { $sum: "$cues" } } }]);
        if ((used?.cues ?? 0) + cues.length > config.TRANSLATE_CUES_PER_DAY) throw new ApiError(429, "RATE_LIMITED", "You have reached today's translation limit. Try again tomorrow.");
        await TranslationRun.create({ userId: req.user._id, cues: cues.length });

        let gone = false;
        res.on("close", () => {
          if (!res.writableEnded) gone = true; // the Tutor left: stop calling the AI service
        });
        const translated = await translateCues({ aiTutor, cues, from: source.language, to: language, deadlineMs: TRANSLATE_DEADLINE_MS, stopped: () => gone });
        if (!translated) return undefined;
        const vtt = formatVtt(translated);
        const key = `${randomUUID()}.vtt`;
        const sizeBytes = await storage.save(key, Readable.from([Buffer.from(vtt, "utf8")]), { maxBytes: TRANSLATED_MAX_BYTES });
        const base = source.name.replace(/\.vtt$/i, "");
        const upload = await Upload.create({ ownerId: req.user._id, kind: "subtitle", name: `${base}.${language}.vtt`.slice(0, 200), mimeType: "text/vtt", sizeBytes, language, translatedFrom: source.language, sourceUploadId: source._id, storageKey: key });
        return ok(res, { ...uploadView(upload), translatedFrom: source.language, cues: cues.length }, 201);
      } finally {
        running.delete(userId);
      }
    }),
  );

  /*
   * Automatic subtitles from the video's speech (M7-FE-4, D10). The Tutor starts a job for one of their uploaded videos; the
   * language service transcribes it in the background and the result is a subtitle upload marked auto-generated.
   */
  let healthy = { at: 0, ok: false };
  router.get(
    "/uploads/subtitle/generate/status",
    authenticate(config),
    requireRole("tutor"),
    handler(async (_req, res) => {
      if (!languageService.configured) return ok(res, { available: false, configured: false });
      // A healthy answer is trusted for 30 s; a failed one for 5 s only, because a sleeping service (free hosting) wakes on this very request.
      if (Date.now() - healthy.at > (healthy.ok ? 30_000 : 5_000)) healthy = { at: Date.now(), ok: await languageService.health() };
      ok(res, { available: healthy.ok, configured: true });
    }),
  );

  const jobView = async (job) => {
    const upload = job.resultUploadId ? await Upload.findById(job.resultUploadId) : null;
    return {
      jobId: String(job._id),
      videoUploadId: String(job.videoUploadId),
      status: job.status,
      error: job.error,
      language: job.detectedLanguage,
      cues: job.cues,
      createdAt: job.createdAt,
      upload: upload ? { ...uploadView(upload), autoGenerated: true } : null,
    };
  };

  router.post(
    "/uploads/video/:uploadId/subtitles",
    authenticate(config),
    requireRole("tutor"),
    requireCsrf,
    handler(async (req, res) => {
      const { language } = parse(generateBody, req.body ?? {});
      const video = isId(req.params.uploadId) ? await Upload.findOne({ _id: req.params.uploadId, ownerId: req.user._id, kind: "video" }) : null;
      if (!video) throw new ApiError(404, "NOT_FOUND", "That video could not be found. Upload it again.");
      if (!languageService.configured) throw new ApiError(503, "LANGUAGE_UNAVAILABLE", "Automatic subtitles are not set up on this server: the language service is not configured.");
      const spoken = language === "auto" ? null : language;
      const active = await SubtitleJob.findOne({ ownerId: req.user._id, videoUploadId: video._id, status: { $in: ["queued", "running"] } });
      if (active) return ok(res, await jobView(active));
      // The same video was already transcribed (in the same language, or detected): hand that back instead of doing it again.
      const done = await SubtitleJob.findOne({ ownerId: req.user._id, videoUploadId: video._id, status: "done", ...(spoken ? { detectedLanguage: spoken } : {}) }).sort({ createdAt: -1 });
      if (done && (await Upload.exists({ _id: done.resultUploadId }))) return ok(res, { ...(await jobView(done)), reused: true });
      if (!(await takeQuota(req.user._id, "generateQuota", config.GENERATE_PER_DAY, 24 * 60 * 60_000))) {
        throw new ApiError(429, "RATE_LIMITED", "You have reached today's limit for automatic subtitles. Try again tomorrow.");
      }
      const job = await SubtitleJob.create({ ownerId: req.user._id, videoUploadId: video._id, language: spoken });
      subtitleWorker.kick();
      ok(res, await jobView(job), 202);
    }),
  );

  router.get(
    "/uploads/subtitle/jobs/:jobId",
    authenticate(config),
    requireRole("tutor"),
    handler(async (req, res) => {
      const job = isId(req.params.jobId) ? await SubtitleJob.findOne({ _id: req.params.jobId, ownerId: req.user._id }) : null;
      if (!job) throw new ApiError(404, "NOT_FOUND", "That job could not be found.");
      ok(res, await jobView(job));
    }),
  );

  /*
   * Automatic captions for viewers (owner's request, 2026-12-28): a published item's reviewed subtitles in any platform
   * language. Anyone who may read the reviewed track may read its captions. Saved captions return at once; a missing one is
   * translated once and then saved for everyone, within a daily limit per viewer and for the platform (lib/captions.js).
   */
  const perMinute = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (req) => String(req.user._id) });
  router.get(
    "/captions/:contentId",
    authenticate(config),
    perMinute,
    handler(async (req, res) => {
      const { language, lessonId, saved } = parse(captionQuery, req.query);
      const content = isId(req.params.contentId) ? await Content.findOne({ _id: req.params.contentId, status: "Published" }) : null;
      const tracks = content && tracksFor(content, lessonId);
      const source = tracks && sourceTrack(tracks);
      const upload = source && (await Upload.findById(source.uploadId));
      if (!upload) throw new ApiError(404, "NOT_FOUND", "This lesson has no subtitles to make captions from.");
      await requireAccess(req.user, upload);
      const own = tracks.find((t) => t.language === language);
      if (own) return ok(res, { language, uploadId: String(own.uploadId), cues: null });
      const ready = await captions.saved(content, lessonId, language);
      if (!ready && saved) return ok(res, { language, cues: null }); // the player asks only for what is ready until a viewer picks the language
      const admit = () => takeQuota(req.user._id, "captionQuota", config.CAPTIONS_PER_USER_PER_DAY, 24 * 60 * 60_000);
      const caption = ready ?? (await captions.get(content, lessonId, language, { admit }));
      ok(res, { language, sourceLanguage: caption.sourceLanguage, machineTranslated: true, cues: caption.cues.map(({ start, end, text }) => ({ start, end, text })) });
    }),
  );

  return router;
}
