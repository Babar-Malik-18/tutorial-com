import { Router } from "express";
import { z } from "zod";
import { Comment, Content, Enrollment, History, Like, Playlist, ViewEvent, ViewMark, WatchProgress } from "../models/index.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { authenticate, requireCsrf } from "../lib/auth.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";

/**
 * Learning and engagement for the signed-in user (M5-FE-1…3, M4-FE-2…4). Every route acts on the caller only: no user id is
 * ever accepted, so ownership cannot be bypassed. Titles are read from the published content, never trusted from the client.
 * Paid courses cannot be enrolled here: the payment flow (M10) must confirm a payment first, and no payment provider is configured yet.
 */
const isId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
const id = z.string().trim().min(1).max(100);
const HISTORY_LIMIT = 50;
const VIEW_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Claims the one counted view per user and lesson per 24 h. Both steps are atomic, so two requests at once cannot both count, and
 * clearing watch history does not reopen the window (the mark lives in its own collection). */
async function claimView(userId, lessonId, now) {
  const renewed = await ViewMark.findOneAndUpdate({ userId, lessonId, countedAt: { $lte: new Date(now - VIEW_WINDOW_MS) } }, { $set: { countedAt: now } });
  if (renewed) return true;
  try {
    await ViewMark.create({ userId, lessonId, countedAt: now });
    return true;
  } catch (error) {
    if (error?.code === 11000) return false; // already counted within the window
    throw error;
  }
}
export const COMMENT_MAX = 500;
export const PLAYLIST_NAME_MAX = 60;
export const DEFAULT_PLAYLIST = "Watch later";

const enrollBody = z.object({ courseId: id });
const completeBody = z.object({ completed: z.boolean() });
const lastBody = z.object({ lessonId: id });
const lessonRef = z.object({ courseId: id, lessonId: id });
const likeBody = z.object({ liked: z.boolean() });
const commentBody = z.object({ text: z.string().trim().min(1, "Write a comment first.").max(COMMENT_MAX, `Keep comments under ${COMMENT_MAX} characters.`) });
const playlistBody = z.object({ name: z.string().trim().min(1, "Give the playlist a name.").max(PLAYLIST_NAME_MAX, `Keep the name under ${PLAYLIST_NAME_MAX} characters.`) });

const enrollmentOf = (e) => ({ courseId: String(e.courseId), enrolledAt: e.enrolledAt.toISOString(), completedLessonIds: e.completedLessonIds, lastLessonId: e.lastLessonId });
const historyOf = (h) => ({ courseId: h.courseId, lessonId: h.lessonId, lessonTitle: h.lessonTitle, courseTitle: h.courseTitle, at: h.watchedAt.toISOString() });
const playlistOf = (p) => ({ id: String(p._id), name: p.name, items: p.items.map((i) => ({ courseId: i.courseId, lessonId: i.lessonId, lessonTitle: i.lessonTitle, courseTitle: i.courseTitle, addedAt: i.addedAt.toISOString() })) });
const commentOf = (c) => ({ id: String(c._id), userId: String(c.userId), name: c.name, text: c.text, at: c.createdAt.toISOString() });

const lessonsOf = (course) => (course.sections ?? []).flatMap((s) => s.lessons ?? []);

/** Finds the published content that owns a lesson. A video's lesson id is the video's own id. */
export async function resolveLesson(lessonId, courseId) {
  let content;
  if (courseId) content = isId(courseId) ? await Content.findOne({ _id: courseId, status: "Published" }) : null;
  else if (isId(lessonId)) content = await Content.findOne({ _id: lessonId, type: "Video", status: "Published" });
  else content = await Content.findOne({ type: "Course", status: "Published", "sections.lessons.id": lessonId });
  if (!content) throw new ApiError(404, "NOT_FOUND", "That lesson is not available.");
  if (content.type === "Video") {
    if (lessonId !== String(content._id)) throw new ApiError(404, "NOT_FOUND", "That lesson is not available.");
    return { content, lesson: { id: lessonId, title: content.title, isFreePreview: true } };
  }
  const lesson = lessonsOf(content).find((l) => l.id === lessonId);
  if (!lesson) throw new ApiError(404, "NOT_FOUND", "That lesson is not available.");
  return { content, lesson };
}

/** Videos are public; a course lesson needs enrollment, or to be a free preview, or to be the Tutor's own (M4-FE-1). */
export async function requireWatchable(user, { content, lesson }) {
  if (content.type === "Video" || lesson.isFreePreview || String(content.ownerId) === String(user._id)) return;
  if (await Enrollment.exists({ userId: user._id, courseId: content._id })) return;
  throw forbidden("Enroll in this course to use this lesson.");
}

/** Returns the user's playlists, creating "Watch later" the first time. */
async function playlistsOf(userId) {
  const lists = await Playlist.find({ userId }).sort({ createdAt: 1 });
  if (lists.some((p) => p.name === DEFAULT_PLAYLIST)) return lists;
  return [await Playlist.create({ userId, name: DEFAULT_PLAYLIST, items: [] }), ...lists];
}

export function learningRouter({ config }) {
  const router = Router();
  const auth = authenticate(config);
  router.use(["/learning", "/engage"], auth);

  /* ───────── M5: enrollment and progress ───────── */

  router.get(
    "/learning",
    handler(async (req, res) => {
      const rows = await Enrollment.find({ userId: req.user._id });
      ok(res, { enrollments: Object.fromEntries(rows.map((e) => [String(e.courseId), enrollmentOf(e)])), payments: [] });
    }),
  );

  router.post(
    "/learning/enroll",
    requireCsrf,
    handler(async (req, res) => {
      const { courseId } = parse(enrollBody, req.body);
      const course = isId(courseId) ? await Content.findOne({ _id: courseId, type: "Course", status: "Published" }) : null;
      if (!course) throw new ApiError(404, "NOT_FOUND", "That course could not be found.");
      if (course.priceMinor > 0) throw new ApiError(402, "PAYMENT_REQUIRED", "This course requires purchase.");
      const result = await Enrollment.updateOne({ userId: req.user._id, courseId: course._id }, { $setOnInsert: { enrolledAt: new Date(), completedLessonIds: [], lastLessonId: null } }, { upsert: true });
      const isNew = result.upsertedCount > 0; // the unique (user, course) index makes concurrent enrollments safe
      const row = await Enrollment.findOne({ userId: req.user._id, courseId: course._id });
      if (isNew) {
        await Content.updateOne({ _id: course._id }, { $inc: { enrolledCount: 1 } });
        await notify(req.user._id, { category: "course", title: `You're enrolled in ${course.title}`, href: `/courses/${course._id}` });
        await notify(course.ownerId, { category: "course", title: `New student enrolled in ${course.title}`, href: "/studio/content" });
        await recordActivity(req.user._id, `Enrolled in ${course.title}`);
      }
      ok(res, enrollmentOf(row), isNew ? 201 : 200);
    }),
  );

  router.put(
    "/learning/:courseId/lessons/:lessonId",
    requireCsrf,
    handler(async (req, res) => {
      const { completed } = parse(completeBody, req.body);
      const { content, lesson } = await resolveLesson(req.params.lessonId, req.params.courseId);
      if (content.type !== "Course") throw new ApiError(404, "NOT_FOUND", "That lesson is not available.");
      const update = completed ? { $addToSet: { completedLessonIds: lesson.id }, $set: { lastLessonId: lesson.id } } : { $pull: { completedLessonIds: lesson.id }, $set: { lastLessonId: lesson.id } };
      const row = await Enrollment.findOneAndUpdate({ userId: req.user._id, courseId: content._id }, update, { returnDocument: "after" });
      if (!row) throw new ApiError(409, "NOT_ENROLLED", "You are not enrolled in this course.");
      ok(res, enrollmentOf(row));
    }),
  );

  router.put(
    "/learning/:courseId/last-lesson",
    requireCsrf,
    handler(async (req, res) => {
      const { lessonId } = parse(lastBody, req.body);
      const { content, lesson } = await resolveLesson(lessonId, req.params.courseId);
      const row = await Enrollment.findOneAndUpdate({ userId: req.user._id, courseId: content._id }, { $set: { lastLessonId: lesson.id } }, { returnDocument: "after" });
      if (!row) throw new ApiError(409, "NOT_ENROLLED", "You are not enrolled in this course.");
      ok(res, enrollmentOf(row));
    }),
  );

  /* ───────── M4: history, likes, comments, playlists ───────── */

  router.get(
    "/engage/state",
    handler(async (req, res) => {
      const [likes, history, playlists] = await Promise.all([
        Like.find({ userId: req.user._id }).sort({ createdAt: -1 }),
        History.find({ userId: req.user._id }).sort({ watchedAt: -1 }).limit(HISTORY_LIMIT),
        playlistsOf(req.user._id),
      ]);
      ok(res, { likes: likes.map((l) => l.lessonId), history: history.map(historyOf), playlists: playlists.map(playlistOf) });
    }),
  );

  /** Records a viewing (M4-FE-4) and counts it once per user and lesson per 24 h. A Tutor's views of their own content are not counted. */
  router.post(
    "/engage/history",
    requireCsrf,
    handler(async (req, res) => {
      const ref = parse(lessonRef, req.body);
      const found = await resolveLesson(ref.lessonId, ref.courseId);
      await requireWatchable(req.user, found);
      const { content, lesson } = found;
      const now = new Date();
      const counts = String(content.ownerId) !== String(req.user._id) && (await claimView(req.user._id, lesson.id, now));
      await History.updateOne(
        { userId: req.user._id, lessonId: lesson.id },
        { $set: { courseId: String(content._id), lessonTitle: lesson.title, courseTitle: content.title, watchedAt: now } },
        { upsert: true },
      );
      if (counts) await Promise.all([Content.updateOne({ _id: content._id }, { $inc: { views: 1 } }), ViewEvent.create({ contentId: content._id, ownerId: content.ownerId, at: now })]);
      const over = await History.find({ userId: req.user._id }).sort({ watchedAt: -1 }).skip(HISTORY_LIMIT).select("_id");
      if (over.length) await History.deleteMany({ _id: { $in: over.map((h) => h._id) } });
      ok(res, { counted: counts });
    }),
  );

  /**
   * How much of a lesson the viewer has watched (M9-FE-2 average watch time): a fraction of its length from seconds actually
   * played. Only the highest value is kept, and a Tutor watching their own content is not recorded.
   */
  router.post(
    "/engage/watch-progress",
    requireCsrf,
    handler(async (req, res) => {
      const ref = parse(lessonRef.extend({ fraction: z.number().min(0).max(1) }), req.body);
      const found = await resolveLesson(ref.lessonId, ref.courseId);
      await requireWatchable(req.user, found);
      const { content, lesson } = found;
      if (String(content.ownerId) === String(req.user._id)) return ok(res, { recorded: false });
      await WatchProgress.updateOne(
        { userId: req.user._id, lessonId: lesson.id },
        { $max: { fraction: Math.round(ref.fraction * 1000) / 1000 }, $set: { contentId: content._id } },
        { upsert: true },
      );
      ok(res, { recorded: true });
    }),
  );

  router.delete(
    "/engage/history",
    requireCsrf,
    handler(async (req, res) => {
      await History.deleteMany({ userId: req.user._id });
      ok(res, null);
    }),
  );

  router.get(
    "/engage/lessons/:lessonId",
    handler(async (req, res) => {
      const found = await resolveLesson(req.params.lessonId);
      await requireWatchable(req.user, found);
      const [likeCount, liked, comments] = await Promise.all([
        Like.countDocuments({ lessonId: found.lesson.id }),
        Like.exists({ userId: req.user._id, lessonId: found.lesson.id }),
        Comment.find({ lessonId: found.lesson.id }).sort({ createdAt: -1 }).limit(100),
      ]);
      ok(res, { likeCount, liked: Boolean(liked), comments: comments.map(commentOf) });
    }),
  );

  router.put(
    "/engage/likes/:lessonId",
    requireCsrf,
    handler(async (req, res) => {
      const { liked } = parse(likeBody, req.body);
      const found = await resolveLesson(req.params.lessonId);
      await requireWatchable(req.user, found);
      const key = { userId: req.user._id, lessonId: found.lesson.id };
      if (liked) await Like.updateOne(key, { $setOnInsert: { courseId: String(found.content._id), lessonTitle: found.lesson.title, courseTitle: found.content.title } }, { upsert: true });
      else await Like.deleteOne(key);
      ok(res, { liked, likeCount: await Like.countDocuments({ lessonId: found.lesson.id }) });
    }),
  );

  router.post(
    "/engage/lessons/:lessonId/comments",
    requireCsrf,
    handler(async (req, res) => {
      const { text } = parse(commentBody, req.body);
      const found = await resolveLesson(req.params.lessonId);
      await requireWatchable(req.user, found);
      const comment = await Comment.create({ lessonId: found.lesson.id, userId: req.user._id, name: req.user.name, text });
      ok(res, commentOf(comment), 201);
    }),
  );

  router.delete(
    "/engage/comments/:commentId",
    requireCsrf,
    handler(async (req, res) => {
      const comment = isId(req.params.commentId) ? await Comment.findById(req.params.commentId) : null;
      if (!comment) throw new ApiError(404, "NOT_FOUND", "That comment no longer exists.");
      if (String(comment.userId) !== String(req.user._id) && !req.user.roles.includes("admin")) throw forbidden("You can only delete your own comments.");
      await comment.deleteOne();
      ok(res, null);
    }),
  );

  router.post(
    "/engage/playlists",
    requireCsrf,
    handler(async (req, res) => {
      const { name } = parse(playlistBody, req.body);
      const mine = await playlistsOf(req.user._id);
      if (mine.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new ApiError(400, "VALIDATION_ERROR", "You already have a playlist with that name.");
      ok(res, playlistOf(await Playlist.create({ userId: req.user._id, name, items: [] })), 201);
    }),
  );

  router.post(
    "/engage/playlists/:playlistId/items",
    requireCsrf,
    handler(async (req, res) => {
      const ref = parse(lessonRef, req.body);
      const list = isId(req.params.playlistId) ? await Playlist.findOne({ _id: req.params.playlistId, userId: req.user._id }) : null;
      if (!list) throw new ApiError(400, "VALIDATION_ERROR", "Choose one of your playlists.");
      const found = await resolveLesson(ref.lessonId, ref.courseId);
      await requireWatchable(req.user, found);
      if (list.items.some((i) => i.lessonId === found.lesson.id)) throw new ApiError(409, "INVALID_STATE", `Already saved in “${list.name}”.`);
      list.items.unshift({ courseId: String(found.content._id), lessonId: found.lesson.id, lessonTitle: found.lesson.title, courseTitle: found.content.title, addedAt: new Date() });
      await list.save();
      ok(res, playlistOf(list), 201);
    }),
  );

  router.delete(
    "/engage/playlists/:playlistId/items/:lessonId",
    requireCsrf,
    handler(async (req, res) => {
      const list = isId(req.params.playlistId) ? await Playlist.findOne({ _id: req.params.playlistId, userId: req.user._id }) : null;
      if (!list) throw new ApiError(404, "NOT_FOUND", "That playlist could not be found.");
      list.items = list.items.filter((i) => i.lessonId !== req.params.lessonId);
      await list.save();
      ok(res, playlistOf(list));
    }),
  );

  return router;
}

