import { Caption, Content, Upload } from "../models/index.js";
import { ApiError } from "./errors.js";
import { SPOKEN_LANGUAGES } from "./subtitleJobs.js";
import { translateCues } from "./translate.js";
import { parseVtt } from "./vtt.js";

export const CAPTION_MAX_CUES = 2000;

/** The subtitle tracks of one playable item: a standalone video, or one lesson of a course. Null when the lesson is unknown. */
export function tracksFor(content, lessonId) {
  if (content.type === "Video") return content.subtitles?.tracks ?? [];
  const lesson = (content.sections ?? []).flatMap((s) => s.lessons ?? []).find((l) => l.id === lessonId);
  return lesson ? (lesson.subtitles?.tracks ?? []) : null;
}

/** The track auto captions are translated from: one the Tutor wrote or generated from speech before an AI-translated one, English first. */
export function sourceTrack(tracks) {
  const own = tracks.filter((t) => !t.machineTranslated);
  const pool = own.length ? own : tracks;
  return pool.find((t) => t.language === "en") ?? pool[0] ?? null;
}

async function readText(storage, key) {
  const chunks = [];
  for await (const chunk of storage.read(key)) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Automatic captions (owner's request, 2026-12-28; M7-FE-1, M7-FE-3, M7-FE-5): every published video or lesson that has
 * reviewed subtitles is offered in all five platform languages. A missing language is machine-translated once from the
 * reviewed track and saved, so every later viewer gets it at once. The player labels these "auto captions".
 */
export function createCaptionService({ storage, aiTutor, logger = console, background = true }) {
  const inFlight = new Map(); // one translation per item and language at a time, shared by everyone waiting for it

  /** The saved auto captions for a language, made now if needed. Null when the Tutor's own track covers that language. */
  async function get(content, lessonId, language) {
    const tracks = tracksFor(content, lessonId) ?? [];
    if (tracks.some((t) => t.language === language)) return null;
    const source = sourceTrack(tracks);
    if (!source) throw new ApiError(404, "NOT_FOUND", "This lesson has no subtitles to make captions from.");
    const key = { contentId: content._id, lessonId: content.type === "Video" ? null : lessonId, language, sourceUploadId: String(source.uploadId) };
    const saved = await Caption.findOne(key).lean();
    if (saved) return saved;
    if (!aiTutor.configured) throw new ApiError(503, "AI_UNAVAILABLE", "Automatic captions are not set up on this server: no AI service key is configured.");
    const id = JSON.stringify([String(key.contentId), key.lessonId, language, key.sourceUploadId]);
    if (!inFlight.has(id)) {
      const run = (async () => {
        const upload = await Upload.findById(source.uploadId);
        if (!upload) throw new ApiError(404, "NOT_FOUND", "The subtitles for this lesson are not available.");
        const cues = parseVtt(await readText(storage, upload.storageKey));
        if (!cues.length || cues.length > CAPTION_MAX_CUES) throw new ApiError(422, "INVALID_FILE", "These subtitles can't be translated automatically.");
        const translated = await translateCues({ aiTutor, cues, from: source.language, to: language });
        return Caption.findOneAndUpdate(key, { $setOnInsert: { ...key, sourceLanguage: source.language, cues: translated } }, { upsert: true, returnDocument: "after", lean: true });
      })().finally(() => inFlight.delete(id));
      inFlight.set(id, run);
    }
    return inFlight.get(id);
  }

  /** Makes every missing language for all published content, one at a time. Stops when the AI service refuses or is busy. */
  async function fillAll() {
    if (!aiTutor.configured) return;
    for (const item of await Content.find({ status: "Published" }).select("type subtitles sections")) {
      const ids = item.type === "Video" ? [null] : item.sections.flatMap((s) => s.lessons ?? []).map((l) => l.id);
      for (const lessonId of ids) {
        const tracks = tracksFor(item, lessonId) ?? [];
        if (!tracks.length) continue;
        for (const language of SPOKEN_LANGUAGES) {
          try {
            await get(item, lessonId, language);
          } catch (error) {
            if (error.code === "AI_LIMITATION" || error.code === "AI_UNAVAILABLE") {
              logger.error?.("Automatic captions paused: the AI service is busy or unavailable. They continue at the next publish or restart, or when a viewer asks.");
              return;
            }
          }
        }
      }
    }
  }

  let running = null;
  let again = false;
  return {
    get,
    /** Starts filling missing captions in the background (off in tests); a call during a run makes it go round once more. */
    kick() {
      return background ? this.fill() : null;
    },
    /** Fills missing captions now and resolves when done. */
    fill() {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        do {
          again = false;
          await fillAll();
        } while (again);
      })()
        .catch(() => logger.error?.("Automatic captions stopped unexpectedly."))
        .finally(() => (running = null));
      return running;
    },
  };
}
