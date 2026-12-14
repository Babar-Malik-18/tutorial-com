import { Router } from "express";
import { z } from "zod";
import { Content, CourseReview, Enrollment } from "../models/index.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";

/**
 * Course ratings (owner's request, 2026-12-13; M5): a learner who finished every lesson of a course rates it from 1 to 5 and may
 * add a comment. Everyone sees the real average and how many rated it, before enrolling. Comments are private: only the
 * course's Tutor and the Admins read them. A learner can change their own rating at any time.
 */
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown course.") });
const reviewBody = z.object({
  rating: z.number().int("Choose 1 to 5 stars.").min(1, "Choose 1 to 5 stars.").max(5, "Choose 1 to 5 stars."),
  comment: z.string().trim().max(1000, "Keep the comment under 1000 characters.").default(""),
});
const reviewParam = z.object({ id: idParam.shape.id, reviewId: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown review.") });
const removeBody = z.object({ reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(300, "Keep the reason under 300 characters.") });
const iso = (d) => (d ? d.toISOString() : null);
const lessonIdsOf = (c) => (c.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => l.id));

/** Finished: enrolled and every lesson of the course is marked complete. */
async function finished(userId, course) {
  const ids = lessonIdsOf(course);
  if (!ids.length) return false;
  const e = await Enrollment.findOne({ userId, courseId: course._id }).select("completedLessonIds");
  const done = new Set(e?.completedLessonIds ?? []);
  return ids.every((id) => done.has(id));
}

async function refreshAverage(courseId) {
  const [row] = await CourseReview.aggregate([{ $match: { courseId } }, { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } }]);
  await Content.updateOne({ _id: courseId }, { ratingAverage: row ? Math.round(row.avg * 100) / 100 : 0, ratingCount: row?.n ?? 0 });
}

export function reviewsRouter({ config }) {
  const router = Router();
  router.use("/course-reviews", authenticate(config));

  async function course(req) {
    const { id } = parse(idParam, req.params);
    const c = await Content.findOne({ _id: id, type: "Course", revisionOf: null });
    if (!c) throw new ApiError(404, "NOT_FOUND", "The course could not be found.");
    return c;
  }

  router.get(
    "/course-reviews/:id/mine",
    handler(async (req, res) => {
      const c = await course(req);
      const [eligible, review] = await Promise.all([finished(req.user._id, c), CourseReview.findOne({ courseId: c._id, userId: req.user._id })]);
      ok(res, { eligible, review: review ? { rating: review.rating, comment: review.comment, updatedAt: iso(review.updatedAt) } : null });
    }),
  );

  router.put(
    "/course-reviews/:id/mine",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(reviewBody, req.body);
      const c = await course(req);
      if (c.status !== "Published") throw new ApiError(409, "INVALID_STATE", "This course is not available.");
      if (String(c.ownerId) === String(req.user._id)) throw forbidden("You can't rate your own course.");
      if (!(await finished(req.user._id, c))) throw new ApiError(403, "NOT_FINISHED", "Finish every lesson of the course to rate it.");
      const before = await CourseReview.findOne({ courseId: c._id, userId: req.user._id });
      const saved = await CourseReview.findOneAndUpdate({ courseId: c._id, userId: req.user._id }, { rating: input.rating, comment: input.comment, name: req.user.name }, { upsert: true, returnDocument: "after" });
      await refreshAverage(c._id);
      if (!before) await notify(c.ownerId, { category: "course", title: `New ${input.rating}-star rating on “${c.title}”`, href: "/studio/content" });
      const fresh = await Content.findById(c._id).select("ratingAverage ratingCount");
      ok(res, { review: { rating: saved.rating, comment: saved.comment, updatedAt: iso(saved.updatedAt) }, rating: { average: fresh.ratingAverage, count: fresh.ratingCount } }, before ? 200 : 201);
    }),
  );

  /** Every rating with its comment: the course's Tutor and the Admins only. */
  router.get(
    "/course-reviews/:id",
    handler(async (req, res) => {
      const c = await course(req);
      if (String(c.ownerId) !== String(req.user._id) && !req.user.roles.includes("admin")) throw forbidden("Only the course's Tutor and the administrators read the comments.");
      const rows = await CourseReview.find({ courseId: c._id }).sort({ updatedAt: -1 }).limit(500);
      const distribution = [1, 2, 3, 4, 5].map((stars) => rows.filter((r) => r.rating === stars).length);
      ok(res, { title: c.title, average: c.ratingAverage ?? 0, count: c.ratingCount ?? 0, distribution, items: rows.map((r) => ({ id: String(r._id), name: r.name, rating: r.rating, comment: r.comment, commentRemoved: Boolean(r.commentRemovedAt), updatedAt: iso(r.updatedAt) })) });
    }),
  );

  /**
   * An Admin deletes a review's comment (owner's request, 2026-12-13). The star rating is real and stays in the average;
   * only the text goes, and the learner is told why.
   */
  router.delete(
    "/course-reviews/:id/comments/:reviewId",
    requireRole("admin"),
    requireCsrf,
    handler(async (req, res) => {
      const { reviewId } = parse(reviewParam, req.params);
      const { reason } = parse(removeBody, req.body ?? {});
      const c = await course(req);
      const r = await CourseReview.findOneAndUpdate({ _id: reviewId, courseId: c._id, comment: { $ne: "" } }, { comment: "", commentRemovedAt: new Date(), commentRemovedReason: reason }, { returnDocument: "after", timestamps: false });
      if (!r) throw new ApiError(404, "NOT_FOUND", "This comment was already deleted.");
      await notify(r.userId, { category: "course", title: `An administrator removed your comment on “${c.title}”`, body: `${reason} Your rating still counts.`, href: `/courses/${c._id}` });
      await recordActivity(req.user._id, `Deleted a review comment on “${c.title}”: ${reason}`);
      ok(res, { deleted: true });
    }),
  );

  return router;
}
