import { Router } from "express";
import { z } from "zod";
import { Content, Enrollment, Session, User, Follow } from "../models/index.js";
import { authenticate, publicUser, requireCsrf, requireRole } from "../lib/auth.js";
import { removeAccount, restoreAccount } from "../lib/accounts.js";
import { ApiError } from "../lib/errors.js";
import { handler, ok, paginate, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";

/** What an Admin sees about an account: the public fields plus when it joined and whether it is suspended (K05, K06). */
const adminView = (u) => ({ ...publicUser(u), createdAt: u.createdAt?.toISOString?.() ?? null, suspendedAt: u.suspendedAt ? u.suspendedAt.toISOString() : null, suspendReason: u.suspendReason || "", accountRemovedAt: u.accountRemovedAt ? u.accountRemovedAt.toISOString() : null, suspendedBefore: Boolean(u.accountRemovedAt && u.suspendedBefore?.at) });

/** What the Admin saw when they pressed the button: restoring a removed account and lifting a suspension are two decisions. */
const reactivateBody = z.object({ removed: z.boolean().default(false) });
const suspendBody = z.object({ reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(300, "Keep the reason under 300 characters.") });
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown account.") });
const RANK_MIN_VOTES = 5;

/**
 * A Tutor's reach, shown as "Learners" (owner's request to sort by followers; there is no follow feature and Subscribe is
 * out of scope, so a Tutor's audience is the distinct learners enrolled in their courses), and their published courses.
 */
async function tutorReach(ownerIds) {
  if (!ownerIds.length) return new Map();
  const courses = await Content.find({ type: "Course", ownerId: { $in: ownerIds }, revisionOf: null }).select("ownerId status");
  const ownerOf = new Map(courses.map((c) => [String(c._id), String(c.ownerId)]));
  const rows = await Enrollment.find({ courseId: { $in: courses.map((c) => c._id) } }).select("courseId userId");
  const out = new Map(ownerIds.map((id) => [String(id), { learners: new Set(), courses: 0 }]));
  for (const c of courses) if (c.status === "Published") out.get(String(c.ownerId)).courses += 1;
  for (const e of rows) out.get(ownerOf.get(String(e.courseId)))?.learners.add(String(e.userId));
  return new Map([...out].map(([id, v]) => [id, { learners: v.learners.size, courses: v.courses }]));
}

/**
 * Admin account management (M1-FE-4, K05–K07). Suspending ends every session at once and blocks sign-in until an Admin
 * reactivates the account; nothing is deleted. Administrator accounts cannot be suspended here, so no Admin can lock out
 * another (or themselves): staff accounts are managed by the platform owner on the server.
 */
export function adminRouter({ config }) {
  const router = Router();
  router.use(authenticate(config), requireRole("admin"));
  router.get(
    "/users",
    handler(async (req, res) => {
      const { items, meta } = await paginate(User, {}, { createdAt: -1 }, req.query, { defaultLimit: 500 });
      const reach = await tutorReach(items.filter((u) => u.roles.includes("tutor")).map((u) => u._id));
      const tutorIds = items.map((u) => u.tutorId).filter(Boolean);
      const followers = new Map((await Follow.aggregate([{ $match: { tutorId: { $in: tutorIds } } }, { $group: { _id: "$tutorId", n: { $sum: 1 } } }])).map((r) => [r._id, r.n]));
      ok(res, { users: items.map((u) => ({ ...adminView(u), ...(reach.get(String(u._id)) ?? { learners: 0, courses: 0 }), followers: u.tutorId ? (followers.get(u.tutorId) ?? 0) : 0 })) }, 200, meta);
    }),
  );

  /**
   * Rankings (owner's request, 2026-12-13): courses by a weighted rating, so 3 five-star ratings don't beat 200 ratings of
   * 4.8 (the IMDb formula: WR = v/(v+m)·R + m/(v+m)·C, with m = RANK_MIN_VOTES and C the mean rating of every rated
   * course). Tutors rank by the same formula over all ratings of their published courses.
   */
  router.get(
    "/rankings",
    handler(async (_req, res) => {
      const courses = await Content.find({ type: "Course", status: "Published", revisionOf: null }).select("title tutorName ownerId ratingAverage ratingCount enrolledCount views publishedAt categoryId level priceMinor");
      const rated = courses.filter((c) => c.ratingCount > 0);
      const totalVotes = rated.reduce((n, c) => n + c.ratingCount, 0);
      const mean = totalVotes ? rated.reduce((n, c) => n + c.ratingAverage * c.ratingCount, 0) / totalVotes : 0;
      const weighted = (avg, votes) => (votes ? (votes / (votes + RANK_MIN_VOTES)) * avg + (RANK_MIN_VOTES / (votes + RANK_MIN_VOTES)) * mean : 0);
      const round = (n) => Math.round(n * 100) / 100;
      const courseRows = courses
        .map((c) => ({ id: String(c._id), title: c.title, tutorName: c.tutorName, tutorId: String(c.ownerId), average: c.ratingAverage ?? 0, ratings: c.ratingCount ?? 0, score: round(weighted(c.ratingAverage ?? 0, c.ratingCount ?? 0)), learners: c.enrolledCount ?? 0, views: c.views ?? 0, categoryId: c.categoryId, level: c.level, priceMinor: c.priceMinor ?? 0, publishedAt: c.publishedAt?.toISOString() ?? null }))
        .sort((a, b) => b.score - a.score || b.ratings - a.ratings || b.learners - a.learners);
      const byTutor = new Map();
      for (const c of courseRows) {
        const t = byTutor.get(c.tutorId) ?? { id: c.tutorId, name: c.tutorName, courses: 0, ratings: 0, sum: 0, learners: 0, views: 0, best: null };
        t.courses += 1;
        t.ratings += c.ratings;
        t.sum += c.average * c.ratings;
        t.learners += c.learners;
        t.views += c.views;
        t.best ??= c.title; // courseRows is sorted, so the first is the best
        byTutor.set(c.tutorId, t);
      }
      const tutors = [...byTutor.values()]
        .map(({ sum, ...t }) => ({ ...t, average: t.ratings ? round(sum / t.ratings) : 0, score: round(weighted(t.ratings ? sum / t.ratings : 0, t.ratings)) }))
        .sort((a, b) => b.score - a.score || b.ratings - a.ratings || b.learners - a.learners);
      ok(res, { minVotes: RANK_MIN_VOTES, mean: round(mean), courses: courseRows.map((c, i) => ({ rank: i + 1, ...c })), tutors: tutors.map((t, i) => ({ rank: i + 1, ...t })) });
    }),
  );

  const target = async (req) => {
    const { id } = parse(idParam, req.params);
    const user = await User.findById(id);
    if (!user) throw new ApiError(404, "NOT_FOUND", "This account no longer exists.");
    if (user.roles.includes("admin")) throw new ApiError(403, "FORBIDDEN", "Administrator accounts can't be suspended.");
    // Content Checkers are added, warned, removed and restored with a reason on the Staff page (owner's decision, 2026-12-13).
    if (user.roles.includes("checker") || user.staffRemovedAt) throw new ApiError(403, "FORBIDDEN", "Manage Content Checkers from the Staff page, where removal needs a reason.");
    return user;
  };

  router.post(
    "/users/:id/suspend",
    requireCsrf,
    handler(async (req, res) => {
      const { reason } = parse(suspendBody, req.body);
      const user = await target(req);
      if (user.suspendedAt) throw new ApiError(409, "CONFLICT", "This account is already suspended.");
      const updated = await User.findOneAndUpdate({ _id: user._id, suspendedAt: null }, { suspendedAt: new Date(), suspendReason: reason, $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
      if (!updated) throw new ApiError(409, "CONFLICT", "This account is already suspended.");
      await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
      await recordActivity(user._id, "Account suspended by an administrator");
      await notify(user._id, { category: "account", title: "Your Tutorial.com account was suspended", body: reason, email: true });
      ok(res, { user: adminView(updated) });
    }),
  );

  /** Remove a Tutor's account: it closes, their content comes down, and they may appeal from the sign-in page (lib/accounts.js). */
  router.post(
    "/users/:id/remove",
    requireCsrf,
    handler(async (req, res) => {
      const { reason } = parse(suspendBody, req.body);
      const user = await target(req);
      if (!user.roles.includes("tutor")) throw new ApiError(409, "INVALID_STATE", "Only a Tutor's account can be removed. Suspend other accounts instead.");
      if (user.accountRemovedAt) throw new ApiError(409, "CONFLICT", "This account is already removed.");
      const updated = await removeAccount(user, req.user._id, reason);
      await recordActivity(user._id, "Account removed by an administrator");
      await recordActivity(req.user._id, `Removed the account of ${user.name}: ${reason}`);
      await notify(user._id, { category: "account", title: "Your Tutorial.com account was removed", body: `${reason} Your videos and courses are no longer public. You can appeal within 30 days: sign in to see the form.`, href: "/login", email: true });
      ok(res, { user: adminView(updated) });
    }),
  );

  router.post(
    "/users/:id/reactivate",
    requireCsrf,
    handler(async (req, res) => {
      const { removed } = parse(reactivateBody, req.body ?? {});
      const user = await target(req);
      if (!user.suspendedAt) throw new ApiError(409, "CONFLICT", "This account is not suspended.");
      const changed = new ApiError(409, "CONFLICT", "This account changed since you opened it. Refresh the page and look again.");
      if (removed !== Boolean(user.accountRemovedAt)) throw changed; // another Admin restored or removed it meanwhile
      const updated = removed ? await restoreAccount(user._id, req.user._id, user.accountRemovedAt) : await User.findOneAndUpdate({ _id: user._id, accountRemovedAt: null, suspendedAt: user.suspendedAt }, { suspendedAt: null, suspendReason: "" }, { returnDocument: "after" });
      if (!updated) throw changed;
      await recordActivity(user._id, "Account reactivated by an administrator");
      await notify(user._id, { category: "account", title: updated.suspendedAt ? "Your content on Tutorial.com is back" : "Your Tutorial.com account was reactivated", body: updated.suspendedAt ? `Your account is still suspended: ${updated.suspendReason}` : "You can sign in again.", href: "/login", email: true });
      ok(res, { user: adminView(updated) });
    }),
  );
  return router;
}
