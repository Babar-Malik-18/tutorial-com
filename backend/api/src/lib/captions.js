import { Caption, CaptionBudget, Content, Upload } from "../models/index.js";
import { ApiError } from "./errors.js";
import { SPOKEN_LANGUAGES } from "./subtitleJobs.js";
import { callsFor, inOwnScript, isBroken, repairCues, translateCues } from "./translate.js";
import { parseVtt } from "./vtt.js";

export const CAPTION_MAX_CUES = 2000;
const BATCH = 60; // most lessons fit in one AI call
const RETRY_AFTER_MS = 60 * 60_000; // times the number of failures so far
const MAX_FAILURES = 4; // then only a new reviewed track is tried again
const PAUSES_MS = [1, 2, 4, 8, 15].map((m) => m * 60_000); // after each refusal in a row: a free AI service is often busy for a minute
const BUDGET_WAIT_MS = 60 * 60_000; // how often to look whether a new day's budget has started
const MAX_REPAIRS = 2; // tries to replace the lines with broken words in captions that are already saved
const MAX_BAD_LESSONS = 3; // in a row: then something is wrong with the service, not with the lessons
const PACE_MS = 8_000; // leaves room for AskTutor under a per-minute limit
const FIRST = ["en", "ur"]; // every lesson gets these before any lesson gets the others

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

/** The day the AI provider's free quota counts by (it resets at midnight Pacific time). */
const quotaDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
const unavailable = (message) => Object.assign(new ApiError(503, "AI_UNAVAILABLE", message), { serviceWide: true });
/** Refused, rate-limited or down: the next request would fail too. Anything else is about this one track. */
const isServiceWide = (error) => error.serviceWide || [401, 403, 429].includes(error.providerStatus) || error.providerStatus >= 500;

/**
 * Automatic captions (owner's request, 2026-12-28; M7-FE-1, M7-FE-3, M7-FE-5): every published video or lesson that has
 * reviewed subtitles is offered in all five platform languages. A missing language is machine-translated once from the
 * reviewed track and saved, so every later viewer gets it at once. The player labels these "auto captions".
 *
 * They use the same AI quota as AskTutor, so spending is bounded: a daily number of calls for the platform, a growing pause
 * while the service refuses, and a growing wait before a track that failed is tried again. The background work goes on by
 * itself after a pause.
 */
export function createCaptionService({ config, storage, aiTutor, logger = console, background = true, pausesMs = PAUSES_MS, paceMs = PACE_MS }) {
  const inFlight = new Map(); // one translation per item and language at a time, shared by everyone waiting for it
  let pausedUntil = 0;
  let refusals = 0; // in a row

  /** The key captions are saved under, or null when there is nothing to translate from. */
  function keyFor(content, lessonId, language) {
    const source = sourceTrack(tracksFor(content, lessonId) ?? []);
    return source && { contentId: content._id, lessonId: content.type === "Video" ? null : lessonId, language, sourceUploadId: String(source.uploadId) };
  }

  /** Captions in Roman letters, saved before translations were checked for it, count as missing and are made again. */
  const usable = (caption, language) => Boolean(caption?.cues.length) && inOwnScript(caption.cues, language);

  /** Captions that are ready, or null. Never calls the AI service. */
  async function saved(content, lessonId, language) {
    const key = keyFor(content, lessonId, language);
    const found = key && (await Caption.findOne(key).lean());
    return usable(found, language) ? found : null;
  }

  async function spend(calls) {
    const day = quotaDay();
    await CaptionBudget.updateOne({ _id: day }, { $setOnInsert: { calls: 0 } }, { upsert: true }).catch((e) => {
      if (e.code !== 11000) throw e; // two servers started the day at once
    });
    const taken = await CaptionBudget.findOneAndUpdate({ _id: day, calls: { $lte: config.CAPTION_CALLS_PER_DAY - calls } }, { $inc: { calls } });
    if (!taken) throw unavailable("Today's new automatic captions are used up. Languages that are ready still work.");
  }

  async function make(content, lessonId, language, admit) {
    const source = sourceTrack(tracksFor(content, lessonId) ?? []);
    const key = keyFor(content, lessonId, language);
    const before = await Caption.findOne(key).lean();
    if (usable(before, language)) return before;
    if (before?.failures && (before.failures >= MAX_FAILURES || Date.now() - before.failedAt < RETRY_AFTER_MS * before.failures)) {
      throw Object.assign(new ApiError(502, "AI_LIMITATION", "These captions could not be made. Please choose another language."), { skipped: true });
    }
    if (Date.now() < pausedUntil) throw unavailable("Automatic captions are paused because the AI service is busy. Try again later.");
    if (admit && !(await admit())) throw new ApiError(429, "RATE_LIMITED", "You have reached today's limit for new captions. Languages that are ready still work.");
    try {
      const upload = await Upload.findById(source.uploadId);
      if (!upload) throw new ApiError(404, "NOT_FOUND", "The subtitles for this lesson are not available.");
      const cues = parseVtt(await readText(storage, upload.storageKey));
      if (!cues.length || cues.length > CAPTION_MAX_CUES) throw new ApiError(422, "INVALID_FILE", "These subtitles can't be translated automatically.");
      await spend(callsFor(cues, BATCH));
      const translated = await translateCues({ aiTutor, cues, from: source.language, to: language, batch: BATCH, maxTokens: 16_384, mayRepair: () => spend(1).then(() => true, () => false) });
      refusals = 0;
      const done = await Caption.findOneAndUpdate(key, { sourceLanguage: source.language, cues: translated, failures: 0, failedAt: null }, { upsert: true, returnDocument: "after", lean: true });
      await Caption.deleteMany({ ...key, sourceUploadId: { $ne: key.sourceUploadId } }); // made from a track that has been replaced
      return done;
    } catch (error) {
      if (isServiceWide(error)) {
        pause(error);
      } else {
        await Caption.updateOne(key, { $set: { sourceLanguage: source.language, failedAt: new Date() }, $inc: { failures: 1 } }, { upsert: true });
      }
      throw error;
    }
  }

  function pause(error) {
    if (error.serviceWide) return; // our own budget or an earlier refusal: the AI service was not asked
    pausedUntil = Date.now() + pausesMs[Math.min(refusals, pausesMs.length - 1)];
    refusals += 1;
  }

  const needsRepair = (caption) => (caption.repairs ?? 0) < MAX_REPAIRS && isBroken(caption.cues, caption.language);

  /** Replaces the lines with broken words in saved captions. Viewers keep seeing the old lines until better ones are there. */
  async function repair(content, lessonId, caption) {
    if (Date.now() < pausedUntil) throw unavailable("Automatic captions are paused because the AI service is busy. Try again later.");
    const upload = await Upload.findById(sourceTrack(tracksFor(content, lessonId) ?? []).uploadId);
    const cues = upload ? parseVtt(await readText(storage, upload.storageKey)) : [];
    let better = caption.cues;
    if (cues.length === caption.cues.length) {
      await spend(1);
      try {
        better = await repairCues({ aiTutor, cues, translated: caption.cues, from: caption.sourceLanguage, to: caption.language });
        refusals = 0;
      } catch (error) {
        if (isServiceWide(error)) {
          pause(error);
          throw error;
        }
      }
    }
    await Caption.updateOne({ _id: caption._id }, { $set: { cues: better }, $inc: { repairs: 1 } });
  }

  /**
   * The auto captions for a language, made now if needed. Null when the Tutor's own track covers that language. `admit` is
   * asked only when a new translation is about to start, so waiting for one or asking again costs a viewer nothing.
   */
  async function get(content, lessonId, language, { admit } = {}) {
    const tracks = tracksFor(content, lessonId) ?? [];
    if (tracks.some((t) => t.language === language)) return null;
    const key = keyFor(content, lessonId, language);
    if (!key) throw new ApiError(404, "NOT_FOUND", "This lesson has no subtitles to make captions from.");
    const ready = await saved(content, lessonId, language);
    if (ready) return ready;
    if (!canMake()) throw unavailable("Automatic captions are not set up on this server.");
    const id = JSON.stringify(key);
    if (!inFlight.has(id)) inFlight.set(id, make(content, lessonId, language, admit).finally(() => inFlight.delete(id)));
    return inFlight.get(id);
  }
  const canMake = () => aiTutor.configured && config.CAPTION_CALLS_PER_DAY > 0;

  /**
   * Makes the missing languages of all published content, and repairs saved ones, one at a time and paced. Stops when the service or the budget does,
   * and then returns how long to wait before going on.
   */
  async function fillAll() {
    if (!canMake()) return 0;
    for (const languages of [FIRST, SPOKEN_LANGUAGES.filter((l) => !FIRST.includes(l))]) {
      const wait = await fillLanguages(languages);
      if (wait) return wait;
    }
    return 0;
  }

  async function fillLanguages(languages) {
    let badLessons = 0;
    for (const item of await Content.find({ status: "Published" }).select("type subtitles sections")) {
      const ids = item.type === "Video" ? [null] : (item.sections ?? []).flatMap((s) => s.lessons ?? []).map((l) => l.id);
      for (const lessonId of ids) {
        const tracks = tracksFor(item, lessonId) ?? [];
        if (!tracks.length) continue;
        let made = 0;
        let failed = 0;
        for (const language of languages) {
          if (tracks.some((t) => t.language === language)) continue;
          const ready = await saved(item, lessonId, language);
          if (ready && !needsRepair(ready)) continue;
          try {
            await (ready ? repair(item, lessonId, ready) : get(item, lessonId, language));
            made += 1;
          } catch (error) {
            if (isServiceWide(error)) {
              const wait = Math.max(pausedUntil - Date.now(), 0) || BUDGET_WAIT_MS;
              logger.error?.(`Automatic captions paused: the AI service is busy or today's budget is used. They go on in ${Math.ceil(wait / 60_000)} min.`);
              return wait;
            }
            if (error.skipped) continue;
            failed += 1; // this track failed on its own: the failure is recorded and the others go on
          }
          if (background) await new Promise((resolve) => setTimeout(resolve, paceMs).unref());
        }
        if (made) badLessons = 0;
        else if (failed) badLessons += 1;
        if (badLessons >= MAX_BAD_LESSONS) {
          logger.error?.("Automatic captions stopped: several lessons in a row could not be translated.");
          return 0;
        }
      }
    }
    return 0;
  }

  /** Makes the missing languages of one item now. Stops when the service or the budget does; one bad track does not stop the others. */
  async function fillFor(item) {
    const ids = item.type === "Video" ? [null] : (item.sections ?? []).flatMap((s) => s.lessons ?? []).map((l) => l.id);
    for (const language of SPOKEN_LANGUAGES) {
      for (const lessonId of ids) {
        if (!tracksFor(item, lessonId)?.length) continue;
        try {
          await get(item, lessonId, language);
        } catch (error) {
          if (isServiceWide(error)) return;
        }
      }
    }
  }

  let running = null;
  let again = false;
  let later = null; // the timer that goes on after a pause
  return {
    get,
    saved,
    canMake,
    fillFor,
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
      clearTimeout(later);
      running = (async () => {
        let wait;
        do {
          again = false;
          wait = await fillAll();
        } while (again && !wait);
        if (wait && background) later = setTimeout(() => this.fill(), wait + 100).unref();
      })()
        .catch(() => logger.error?.("Automatic captions stopped unexpectedly."))
        .finally(() => (running = null));
      return running;
    },
  };
}
