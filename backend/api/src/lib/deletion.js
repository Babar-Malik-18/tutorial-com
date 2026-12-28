import { AccountAppeal, Appeal, Caption, ChatMessage, Comment, Content, CourseReview, Enrollment, History, Like, ModerationCase, Playlist, Report, SubtitleJob, Upload, User, ViewEvent, ViewMark, WatchProgress } from "../models/index.js";
import { deletionDate } from "./appeals.js";
import { ApiError } from "./errors.js";
import { notify } from "./notify.js";

/*
 * Removed content is deleted for good (owner's request, 2026-12-28; M3-FE-6). By itself: content an Admin removed, once its
 * appeals are over (see deletionDate). By an Admin: any removed content, at any time, unless an appeal waits for a decision.
 */
const EVERY_MS = 6 * 60 * 60 * 1000;
const isId = (v) => /^[a-f0-9]{24}$/.test(v);

/**
 * When each item is deleted by itself, as a Map of id to date; items that stay are left out. Content its own Tutor removed
 * stays, and so does content that came down with an account, because it comes back with the account. While a Tutor can't
 * sign in, they can't appeal, so nothing of theirs is deleted.
 */
export async function deletionDates(contents) {
  const removed = contents.filter((c) => c.status === "Removed" && c.removedAt && c.removedBy && String(c.removedBy) !== String(c.ownerId) && !c.removedWithAccount);
  const dates = new Map();
  if (!removed.length) return dates;
  const [appeals, closed] = await Promise.all([
    Appeal.find({ contentId: { $in: removed.map((c) => c._id) } }).sort({ createdAt: 1 }).lean(),
    User.find({ _id: { $in: removed.map((c) => c.ownerId) }, suspendedAt: { $ne: null } }).select("_id").lean(),
  ]);
  const cannotAppeal = new Set(closed.map((u) => String(u._id)));
  for (const c of removed) {
    if (cannotAppeal.has(String(c.ownerId))) continue;
    const date = deletionDate(c.removedAt, appeals.filter((a) => String(a.contentId) === String(c._id) && a.removedAt.getTime() === c.removedAt.getTime()));
    if (date) dates.set(String(c._id), date);
  }
  return dates;
}

/** Every upload id inside an item: its video, thumbnail, notes and subtitles, and those of its lessons. */
function uploadIds(value, found = new Set()) {
  if (Array.isArray(value)) for (const v of value) uploadIds(v, found);
  else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "uploadId") found.add(String(v));
      else uploadIds(v, found);
    }
  }
  return found;
}
const FILES = "file thumbnail notes subtitles sections";
const filesOf = (items) => uploadIds(items.map(({ file, thumbnail, notes, subtitles, sections }) => [file, thumbnail, notes, subtitles, sections]));

/** Deletes the files that only these deleted items used, with the subtitles made from them. */
async function deleteFiles(ownerId, items, { storage, logger }) {
  const stillUsed = filesOf(await Content.find({ ownerId }).select(FILES).lean());
  const gone = new Map();
  let next = [...filesOf(items)].filter((id) => isId(id) && !stillUsed.has(id));
  let where = { _id: { $in: next } };
  while (next.length) {
    const found = (await Upload.find({ ownerId, ...where }).select("storageKey").lean()).filter((u) => !gone.has(String(u._id)) && !stillUsed.has(String(u._id)));
    for (const u of found) gone.set(String(u._id), u);
    next = found.map((u) => u._id);
    where = { $or: [{ sourceUploadId: { $in: next } }, { generatedFrom: { $in: next } }] }; // then what was made from those
  }
  await SubtitleJob.deleteMany({ videoUploadId: { $in: [...gone.keys()] } });
  for (const u of gone.values()) {
    try {
      await storage.remove(u.storageKey);
      await Upload.deleteOne({ _id: u._id });
    } catch (error) {
      logger.error?.(`A file of deleted content could not be removed: ${error.message}`); // its row stays, so the file can still be found
    }
  }
}

/**
 * Deletes one removed item for good, with its files, edits, captions and what learners left on it. Returns false when it
 * was restored or deleted meanwhile. An edit shares its lessons with the live content, so what learners left there stays.
 */
export async function deleteContent(content, { storage, logger = console }) {
  const c = await Content.findOneAndDelete({ _id: content._id, status: "Removed", removedAt: content.removedAt }).lean();
  if (!c) return false;
  const edits = await Content.find({ revisionOf: c._id }).lean();
  await Content.deleteMany({ revisionOf: c._id });
  const ids = [c, ...edits].map((x) => x._id);
  const about = { contentId: { $in: ids } };
  await Promise.all([Appeal.deleteMany(about), Report.deleteMany(about), ModerationCase.deleteMany(about), Caption.deleteMany(about)]);
  if (!c.revisionOf) {
    const lessons = c.type === "Course" ? (c.sections ?? []).flatMap((s) => (s?.lessons ?? []).map((l) => l?.id)).filter(Boolean) : [String(c._id)];
    const onLesson = { lessonId: { $in: lessons } };
    await Promise.all([
      ...[History, Like, Comment, ChatMessage, ViewMark, WatchProgress].map((Model) => Model.deleteMany(onLesson)),
      Playlist.updateMany({ "items.lessonId": { $in: lessons } }, { $pull: { items: onLesson } }),
      ViewEvent.deleteMany({ contentId: c._id }),
      Enrollment.deleteMany({ courseId: c._id }),
      CourseReview.deleteMany({ courseId: c._id }),
    ]);
  }
  await deleteFiles(c.ownerId, [c, ...edits], { storage, logger });
  return true;
}

const tellTutor = (c, body) => notify(c.ownerId, { category: "content", title: `“${c.title}” was deleted for good`, body, href: "/studio/content" });

/** An Admin deletes removed content now. An appeal that waits must be answered first. */
export async function deleteByAdmin(c, { storage, logger }) {
  if (c.status !== "Removed") throw new ApiError(409, "INVALID_STATE", "This content is still in use. Remove it first, then you can delete it for good.");
  const waiting = (await Appeal.exists({ contentId: c._id, status: "Pending" })) || (c.removedWithAccount && (await AccountAppeal.exists({ userId: c.ownerId, status: "Pending" })));
  if (waiting) throw new ApiError(409, "INVALID_STATE", "The Tutor's appeal is waiting for a decision. Answer it on the Appeals page first.");
  if (!(await deleteContent(c, { storage, logger }))) throw new ApiError(409, "INVALID_STATE", "This content was changed meanwhile. Refresh and look again.");
  await tellTutor(c, "An administrator deleted it. It can't be brought back.");
}

/** Deletes what is due, at startup and every few hours while the server runs. */
export function createCleanup({ storage, logger = console }) {
  const cleanup = {
    async run() {
      const due = async (contents) => {
        const dates = await deletionDates(contents);
        return contents.filter((c) => dates.has(String(c._id)) && dates.get(String(c._id)).getTime() <= Date.now());
      };
      for (const c of await due(await Content.find({ status: "Removed" }))) {
        try {
          if (!(await due([c])).length) continue; // an appeal came in while the ones before it were deleted
          if (await deleteContent(c, { storage, logger })) await tellTutor(c, "An administrator had removed it, and the time to appeal is over.");
        } catch (error) {
          logger.error?.(`Removed content could not be deleted: ${error.message}`);
        }
      }
    },
    start() {
      const run = () => cleanup.run().catch((error) => logger.error?.(`The cleanup of removed content stopped: ${error.message}`));
      run();
      setInterval(run, EVERY_MS).unref();
    },
  };
  return cleanup;
}
