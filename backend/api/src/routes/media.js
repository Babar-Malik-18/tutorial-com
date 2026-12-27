import { randomUUID } from "node:crypto";
import { Router } from "express";
import { Content, Enrollment, Upload } from "../models/index.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { handler, ok } from "../lib/http.js";
import { PREF_LANGUAGES } from "../lib/constants.js";

/**
 * Video and subtitle upload and playback (M3-FE-1, M4-FE-1, M7-FE-4; D11 working assumptions). Only Tutors upload. A file is checked by its
 * real bytes, not only its declared type, and can be played only by people who may see the content that uses it:
 * its owner, an Admin, the assigned Checker, or anyone signed in for published content (a paid course's lessons also need enrollment or a free preview).
 */
const VIDEO_TYPES = { "video/mp4": "mp4", "video/webm": "webm" };
export const SUBTITLE_MAX_BYTES = 512 * 1024;
const isId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);

const decode = (raw) => {
  try {
    return decodeURIComponent(String(raw ?? ""));
  } catch {
    return String(raw ?? "");
  }
};
/** A display name only: path separators and control characters are replaced, and it is never used as a path. */
const cleanName = (raw, fallback) => {
  const name = [...decode(raw)].map((ch) => (ch === "/" || ch === "\\" || ch.charCodeAt(0) < 32 ? "_" : ch)).join("").trim().slice(0, 200);
  return name || fallback;
};

/** MP4 files have "ftyp" at byte 4; WebM files start with the EBML header 1A 45 DF A3. */
const looksLike = (mime, head) => (mime === "video/mp4" ? head.length >= 8 && head.subarray(4, 8).toString("latin1") === "ftyp" : head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3);

/** Thumbnails (M3-FE-1): JPEG, PNG or WebP up to 2 MB, checked by their first bytes. The browser re-encodes chosen images to JPEG first. */
const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;
const looksLikeImage = (mime, head) => {
  if (mime === "image/jpeg") return head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (mime === "image/png") return head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return head.length >= 12 && head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
};

/** Study notes (M4-FE-5): PDF, plain text or Markdown up to 5 MB. PDFs are checked by their header; text must not contain NUL bytes. */
const NOTES_TYPES = { "application/pdf": "pdf", "text/plain": "txt", "text/markdown": "md" };
export const NOTES_MAX_BYTES = 5 * 1024 * 1024;
const looksLikeNotes = (mime, head) => (mime === "application/pdf" ? head.subarray(0, 5).toString("latin1") === "%PDF-" : !head.includes(0));

export const uploadView = (u) => ({ uploadId: String(u._id), kind: u.kind, name: u.name, mimeType: u.mimeType, sizeBytes: u.sizeBytes, durationSec: u.durationSec, language: u.language, storage: "local" });

/** Who may fetch this upload. Returns true or throws 403/404. */
export async function requireAccess(user, upload) {
  if (String(upload.ownerId) === String(user._id) || user.roles.includes("admin")) return;
  const id = String(upload._id);
  // A file can be used by a live item and by its revision under review (M3-FE-8): access is granted if any holder allows it.
  const holders = await Content.find({
    $or: [{ "file.uploadId": id }, { "thumbnail.uploadId": id }, { "notes.uploadId": id }, { "subtitles.tracks.uploadId": id }, { "sections.lessons.file.uploadId": id }, { "sections.lessons.subtitles.tracks.uploadId": id }],
  }).select("type status checkerId ownerId sections");
  let refusal = new ApiError(404, "NOT_FOUND", "That file is not available.");
  for (const holder of holders) {
    if (await holderAllows(user, upload, holder)) return;
    if (holder.status === "Published" && holder.type === "Course") refusal = forbidden("Enroll in this course to watch this lesson.");
  }
  throw refusal;
}

async function holderAllows(user, upload, holder) {
  const id = String(upload._id);
  if (user.roles.includes("checker") && holder.checkerId && String(holder.checkerId) === String(user._id) && ["WithChecker", "AwaitingAdmin", "Published"].includes(holder.status)) return true;
  if (holder.status !== "Published") return false;
  if (upload.kind === "thumbnail") return true; // a published item's thumbnail is public (see /thumbnails)
  if (holder.type === "Video") return true; // published standalone videos are open to any signed-in user
  const lesson = (holder.sections ?? []).flatMap((s) => s.lessons ?? []).find((l) => l.file?.uploadId === id || l.subtitles?.tracks?.some((t) => t.uploadId === id));
  if (lesson?.isFreePreview) return true;
  return Boolean(await Enrollment.exists({ userId: user._id, courseId: holder._id }));
}

export function mediaRouter({ config, storage }) {
  const router = Router();
  const auth = authenticate(config);

  /** Reads the raw request body into storage. The body is the file itself (no multipart), so memory use stays flat for large videos. */
  async function receive(req, { kind, mimeTypes, maxBytes, ext }) {
    const mime = String(req.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const expected = { video: "Upload an MP4 or WebM video.", subtitle: "Upload a WebVTT (.vtt) subtitle file.", thumbnail: "Upload a JPG, PNG or WebP image.", notes: "Upload the notes as a PDF, TXT or Markdown (.md) file." };
    if (!(mime in mimeTypes)) throw new ApiError(415, "UNSUPPORTED_TYPE", expected[kind]);
    const length = Number(req.get("content-length"));
    if (!Number.isFinite(length) || length <= 0) throw new ApiError(411, "LENGTH_REQUIRED", "The file size must be sent with the upload.");
    if (length > maxBytes) throw new ApiError(413, "FILE_TOO_LARGE", `That file is larger than the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`);
    const key = `${randomUUID()}.${ext(mime)}`;
    const sizeBytes = await storage.save(key, req, { maxBytes });
    return { key, mime, sizeBytes };
  }

  router.put(
    "/uploads/video",
    auth,
    requireRole("tutor"),
    requireCsrf,
    handler(async (req, res) => {
      const duration = req.get("x-duration-sec") === undefined ? 0 : Number(req.get("x-duration-sec"));
      if (!Number.isFinite(duration) || duration < 0) throw new ApiError(400, "VALIDATION_ERROR", "The video length is not valid.");
      if (duration > config.VIDEO_MAX_SECONDS) throw new ApiError(400, "VIDEO_TOO_LONG", `Videos can be at most ${Math.round(config.VIDEO_MAX_SECONDS / 60)} minutes long.`);
      const { key, mime, sizeBytes } = await receive(req, { kind: "video", mimeTypes: VIDEO_TYPES, maxBytes: config.UPLOAD_MAX_BYTES, ext: (m) => VIDEO_TYPES[m] });
      if (!looksLike(mime, await storage.head(key, 16))) {
        await storage.remove(key);
        throw new ApiError(400, "INVALID_FILE", "That file is not a valid MP4 or WebM video.");
      }
      const upload = await Upload.create({ ownerId: req.user._id, kind: "video", name: cleanName(req.get("x-file-name"), `video.${VIDEO_TYPES[mime]}`), mimeType: mime, sizeBytes, durationSec: Math.round(duration), storageKey: key });
      ok(res, uploadView(upload), 201);
    }),
  );

  router.put(
    "/uploads/thumbnail",
    auth,
    requireRole("tutor"),
    requireCsrf,
    handler(async (req, res) => {
      const { key, mime, sizeBytes } = await receive(req, { kind: "thumbnail", mimeTypes: IMAGE_TYPES, maxBytes: THUMBNAIL_MAX_BYTES, ext: (m) => IMAGE_TYPES[m] });
      if (!looksLikeImage(mime, await storage.head(key, 16))) {
        await storage.remove(key);
        throw new ApiError(400, "INVALID_FILE", "That file is not a valid JPG, PNG or WebP image.");
      }
      const upload = await Upload.create({ ownerId: req.user._id, kind: "thumbnail", name: cleanName(req.get("x-file-name"), `thumbnail.${IMAGE_TYPES[mime]}`), mimeType: mime, sizeBytes, storageKey: key });
      ok(res, uploadView(upload), 201);
    }),
  );

  /**
   * A published video's or course's thumbnail, for anyone (the catalog is public, M8-FE-1). Unpublished thumbnails are
   * only served through /media to people who may see the draft.
   */
  router.get(
    "/thumbnails/:uploadId",
    handler(async (req, res) => {
      const id = req.params.uploadId;
      const upload = isId(id) ? await Upload.findOne({ _id: id, kind: "thumbnail" }) : null;
      if (!upload || !(await Content.exists({ "thumbnail.uploadId": id, status: "Published" }))) throw new ApiError(404, "NOT_FOUND", "That image is not available.");
      res.set({ "Content-Type": upload.mimeType, "Content-Length": String(upload.sizeBytes), "Cache-Control": "public, max-age=86400", "Cross-Origin-Resource-Policy": "cross-origin", "X-Content-Type-Options": "nosniff" });
      const stream = storage.read(upload.storageKey);
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      return stream.pipe(res);
    }),
  );

  router.put(
    "/uploads/subtitle",
    auth,
    requireRole("tutor"),
    requireCsrf,
    handler(async (req, res) => {
      const language = String(req.query.language ?? "");
      if (!PREF_LANGUAGES.includes(language) || language === "off") throw new ApiError(400, "VALIDATION_ERROR", "Choose a supported subtitle language.");
      const { key, mime, sizeBytes } = await receive(req, { kind: "subtitle", mimeTypes: { "text/vtt": 1 }, maxBytes: SUBTITLE_MAX_BYTES, ext: () => "vtt" });
      const head = (await storage.head(key, 8)).toString("utf8").replace(/^\uFEFF/, "");
      if (!head.startsWith("WEBVTT")) {
        await storage.remove(key);
        throw new ApiError(400, "INVALID_FILE", "That is not a WebVTT subtitle file (it must start with WEBVTT).");
      }
      const upload = await Upload.create({ ownerId: req.user._id, kind: "subtitle", name: cleanName(req.get("x-file-name"), `${language}.vtt`), mimeType: mime, sizeBytes, language, storageKey: key });
      ok(res, uploadView(upload), 201);
    }),
  );

  router.put(
    "/uploads/notes",
    auth,
    requireRole("tutor"),
    requireCsrf,
    handler(async (req, res) => {
      // Stored with a neutral ".notes" key; the real type is kept on the upload record and sent when the file is served.
      const { key, mime, sizeBytes } = await receive(req, { kind: "notes", mimeTypes: NOTES_TYPES, maxBytes: NOTES_MAX_BYTES, ext: () => "notes" });
      if (!looksLikeNotes(mime, await storage.head(key, 512))) {
        await storage.remove(key);
        throw new ApiError(400, "INVALID_FILE", "That file is not a valid PDF, TXT or Markdown file.");
      }
      const upload = await Upload.create({ ownerId: req.user._id, kind: "notes", name: cleanName(req.get("x-file-name"), `notes.${NOTES_TYPES[mime]}`), mimeType: mime, sizeBytes, storageKey: key });
      ok(res, uploadView(upload), 201);
    }),
  );

  /** Streams a file with HTTP range support, so players can seek. */
  router.get(
    "/media/:uploadId",
    auth,
    handler(async (req, res) => {
      const upload = isId(req.params.uploadId) ? await Upload.findById(req.params.uploadId) : null;
      if (!upload) throw new ApiError(404, "NOT_FOUND", "That file is not available.");
      await requireAccess(req.user, upload);
      const size = await storage.size(upload.storageKey).catch(() => {
        throw new ApiError(404, "NOT_FOUND", "That file is not available.");
      });
      res.set({ "Content-Type": upload.mimeType, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600", "Cross-Origin-Resource-Policy": "cross-origin", "X-Content-Type-Options": "nosniff" });
      if (upload.kind === "notes") {
        // Notes are always downloaded, never shown inside the API's own origin.
        const ascii = upload.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
        res.set("Content-Disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(upload.name)}`);
      }
      const header = req.get("range");
      let start = 0;
      let end = size - 1;
      if (header) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(header);
        if (!m || (m[1] === "" && m[2] === "")) return res.status(416).set("Content-Range", `bytes */${size}`).end();
        if (m[1] === "") {
          start = Math.max(0, size - Number(m[2])); // the last N bytes
        } else {
          start = Number(m[1]);
          if (m[2] !== "") end = Math.min(end, Number(m[2]));
        }
        if (start > end || start >= size) return res.status(416).set("Content-Range", `bytes */${size}`).end();
        res.status(206).set("Content-Range", `bytes ${start}-${end}/${size}`);
      }
      res.set("Content-Length", String(end - start + 1));
      const stream = storage.read(upload.storageKey, { start, end });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy()); // a player that seeks or leaves aborts the request: release the file at once
      return stream.pipe(res);
    }),
  );

  return router;
}
