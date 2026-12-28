import { Content } from "../models/index.js";
import { SPOKEN_LANGUAGES } from "./subtitleJobs.js";

/**
 * A new submission is made ready before the Admin sees it (owner's request, 2026-12-28; M3-FE-2, M7-FE-1, M7-FE-4): subtitles
 * from the speech where the Tutor gave none, then automatic captions in the other platform languages. Then it appears in the
 * Admin's list and the Admin is told. It never waits for long: when a service fails or the time is up it goes on as it is, and
 * what is missing is made after it is published.
 */
export const PREPARE_MAX_MS = 10 * 60_000;
const lessonsOf = (c) => (c.type === "Video" ? [c] : (c.sections ?? []).flatMap((s) => s?.lessons ?? [])).filter((l) => l?.file?.uploadId);
/** Two minutes and one more for each video: a language service on free hosting may need a minute to wake. */
const limitFor = (c) => Math.min(PREPARE_MAX_MS, (2 + lessonsOf(c).length) * 60_000);

export const isPreparing = (c) => c.status === "Submitted" && Boolean(c.preparingSince) && Date.now() - c.preparingSince.getTime() < PREPARE_MAX_MS;
/** Leaves out what is still being prepared. An item is never hidden for longer than PREPARE_MAX_MS, whatever happened to its preparation. */
export const readyForAdmin = () => ({ $nor: [{ status: "Submitted", preparingSince: { $gt: new Date(Date.now() - PREPARE_MAX_MS) } }] });

/** `announce` tells the Admin and the Tutor that the submission has arrived. */
export function createPreparation({ subtitleWorker, captions, announce, enabled = true, limitMs = null, logger = console }) {
  const running = new Set();

  async function prepare(content) {
    if (subtitleWorker.configured) await subtitleWorker.fillFor(content._id);
    if (content.revisionOf || !captions.canMake()) return; // an edit's captions are made for the live content, once it is published
    const now = await Content.findById(content._id);
    if (now) await captions.fillFor(now);
  }

  async function run(content) {
    const left = (limitMs ?? limitFor(content)) - (Date.now() - content.preparingSince.getTime());
    let timer;
    const timeUp = new Promise((resolve) => (timer = setTimeout(resolve, Math.max(left, 0))));
    await Promise.race([prepare(content).catch((error) => logger.error?.(`A submission could not be fully prepared: ${error.message}`)), timeUp]);
    clearTimeout(timer);
    const ready = await Content.findOneAndUpdate({ _id: content._id, status: "Submitted", preparingSince: content.preparingSince }, { preparingSince: null }, { returnDocument: "after" });
    if (ready) await announce(ready, { prepared: lessonsOf(ready).every((l) => l.subtitles?.tracks?.length) }); // null: withdrawn, removed or submitted again meanwhile
  }

  return {
    /** Whether this submission has anything to prepare: a video without subtitles, or a language that is missing. */
    needed(content) {
      if (!enabled) return false;
      return lessonsOf(content).some((l) => {
        const tracks = l.subtitles?.tracks ?? [];
        if (!tracks.length) return subtitleWorker.configured;
        return !content.revisionOf && captions.canMake() && SPOKEN_LANGUAGES.some((code) => !tracks.some((t) => t.language === code));
      });
    },
    start(content) {
      const job = run(content)
        .catch((error) => logger.error?.(`A submission could not be sent on: ${error.message}`))
        .finally(() => running.delete(job));
      running.add(job);
    },
    /** At startup: what was being prepared when the server stopped goes on, within the time it had. */
    async resume() {
      for (const c of await Content.find({ status: "Submitted", preparingSince: { $ne: null } })) this.start(c);
    },
    async settled() {
      while (running.size) await Promise.all(running);
    },
  };
}
