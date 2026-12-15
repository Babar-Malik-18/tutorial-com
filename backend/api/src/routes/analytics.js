import { Router } from "express";
import { ChatMessage, Comment, Content, Enrollment, Follow, Like, ViewEvent, WatchProgress } from "../models/index.js";
import { authenticate, requireRole } from "../lib/auth.js";
import { handler, ok } from "../lib/http.js";
import { ApiError } from "../lib/errors.js";

/**
 * Tutor analytics (M9-FE-2). Every figure is counted from stored records, only for the signed-in Tutor's own published content,
 * so one Tutor can never read another's numbers. What the platform does not record (revenue) is not reported.
 * Views per day: counted views (once per viewer per 24 h) over the last 30 days, in UTC days. Average watch: the mean share of
 * a lesson's length that viewers actually played, over every viewer and lesson recorded for the content.
 * Completion (M9-FE-5, DOC-07 5.1.1): an enrollment is complete when every lesson of the course is in completedLessonIds;
 * average progress = completed lessons / lessons x 100, averaged over enrollments.
 */
const lessonIdsOf = (c) => (c.type === "Video" ? [String(c._id)] : (c.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => l.id)));

export const DAYS = 30; // the default range
export const RANGES = [7, 30, 90]; // the ranges a Tutor can choose for views per day
const DAY_MS = 24 * 60 * 60 * 1000;
const dayOf = (date) => date.toISOString().slice(0, 10);

/** The last `days` UTC days, oldest first, each with its count of views (0 when none); one content item, or all of the owner's. */
async function viewsByDay(ownerId, { days = DAYS, contentId = null } = {}, now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * DAY_MS);
  const counted = await ViewEvent.aggregate([
    { $match: { ownerId, at: { $gte: start }, ...(contentId && { contentId }) } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$at" } }, n: { $sum: 1 } } },
  ]);
  const byDay = new Map(counted.map((r) => [r._id, r.n]));
  return Array.from({ length: days }, (_, i) => {
    const day = dayOf(new Date(start.getTime() + i * DAY_MS));
    return { day, views: byDay.get(day) ?? 0 };
  });
}

const countBy = async (Model, match, field) => new Map((await Model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }])).map((r) => [String(r._id), r.n]));

export function analyticsRouter({ config }) {
  const router = Router();

  router.get(
    "/analytics/tutor",
    authenticate(config),
    requireRole("tutor"),
    handler(async (req, res) => {
      // ?days=7|30|90 picks the range of views per day; ?contentId= narrows it to one of the Tutor's published items.
      const days = RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : DAYS;
      const contentId = typeof req.query.contentId === "string" && req.query.contentId ? req.query.contentId : null;
      const items = await Content.find({ ownerId: req.user._id, status: "Published" }).sort({ publishedAt: -1, updatedAt: -1 }).lean();
      const ids = items.map((c) => String(c._id));
      const focus = contentId ? items.find((c) => String(c._id) === contentId) : null;
      if (contentId && !focus) throw new ApiError(404, "NOT_FOUND", "This content is not one of your published items.");
      const lessonOwner = new Map(items.flatMap((c) => lessonIdsOf(c).map((l) => [l, String(c._id)])));

      const [likes, questions, commentsByLesson, enrollments, watched, viewDays, gained] = await Promise.all([
        countBy(Like, { courseId: { $in: ids } }, "courseId"),
        countBy(ChatMessage, { courseId: { $in: ids }, role: "user" }, "courseId"),
        countBy(Comment, { lessonId: { $in: [...lessonOwner.keys()] } }, "lessonId"),
        Enrollment.find({ courseId: { $in: items.filter((c) => c.type === "Course").map((c) => c._id) } }).select("courseId completedLessonIds").lean(),
        WatchProgress.aggregate([{ $match: { contentId: { $in: items.map((c) => c._id) } } }, { $group: { _id: "$contentId", sum: { $sum: "$fraction" }, n: { $sum: 1 } } }]),
        viewsByDay(req.user._id, { days, contentId: focus?._id ?? null }),
        // Followers gained (owner's request, 2026-12-15): learners who followed the Tutor from this video or course.
        countBy(Follow, { tutorId: req.user.tutorId, sourceContentId: { $in: ids } }, "sourceContentId"),
      ]);
      const watch = new Map(watched.map((w) => [String(w._id), w]));
      const percentOf = (w) => (w?.n ? Math.round((w.sum / w.n) * 100) : null); // null when nobody has watched yet, which is not 0%
      const comments = new Map();
      for (const [lessonId, n] of commentsByLesson) comments.set(lessonOwner.get(lessonId), (comments.get(lessonOwner.get(lessonId)) ?? 0) + n);

      const rows = items.map((c) => {
        const id = String(c._id);
        const lessons = lessonIdsOf(c);
        const row = { id, type: c.type, title: c.title, lessonCount: lessons.length, views: c.views ?? 0, averageWatchPercent: percentOf(watch.get(id)), likes: likes.get(id) ?? 0, comments: comments.get(id) ?? 0, askTutorQuestions: questions.get(id) ?? 0, followersGained: gained.get(id) ?? 0 };
        if (c.type !== "Course") return row;
        const mine = enrollments.filter((e) => String(e.courseId) === id);
        const progress = mine.map((e) => (lessons.length ? lessons.filter((l) => e.completedLessonIds.includes(l)).length / lessons.length : 0));
        return {
          ...row,
          enrollments: mine.length,
          completions: progress.filter((p) => p === 1).length,
          // null when nobody is enrolled: there is no progress to average, which is not the same as 0%.
          averageProgress: progress.length ? Math.round((progress.reduce((a, b) => a + b, 0) / progress.length) * 100) : null,
        };
      });
      const sum = (key) => rows.reduce((total, r) => total + (r[key] ?? 0), 0);
      const allWatch = watched.reduce((t, w) => ({ sum: t.sum + w.sum, n: t.n + w.n }), { sum: 0, n: 0 });
      ok(res, {
        items: rows,
        viewsByDay: viewDays,
        range: days,
        focus: focus ? String(focus._id) : null,
        totals: { averageWatchPercent: percentOf(allWatch), published: rows.length, views: sum("views"), enrollments: sum("enrollments"), completions: sum("completions"), likes: sum("likes"), comments: sum("comments"), askTutorQuestions: sum("askTutorQuestions"), followersGained: sum("followersGained") },
      });
    }),
  );

  return router;
}
