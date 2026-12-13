import { Router } from "express";
import { z } from "zod";
import { Appeal, Content, ModerationCase, REPORT_REASONS, Report, User } from "../models/index.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { moderatingAdmins, superAdminIds } from "../lib/staff.js";

/**
 * Reports and appeals, like YouTube (owner's decisions, 2026-12-13).
 * - Any signed-in learner reports a published video, course or course lesson, once each, with a reason.
 * - Admins see an item once it has more than ADMIN_THRESHOLD unreviewed reports. They allow it (reports are closed) or remove it,
 *   always with a reason. Removal is the Admins' decision only.
 * - The super admin sees only items with more than SUPER_THRESHOLD reports in total, once per 50-report band (51–100, 101–150…).
 *   They forward an item to one Admin, where it is first priority, or skip it (the Admins handle it as usual). Above
 *   NO_SKIP_THRESHOLD reports the super admin can't hide it.
 * - A Tutor appeals an Admin's removal: the first appeal within APPEAL_WINDOW of the removal, a second only after the first
 *   was rejected and APPEAL_WINDOW has passed since that decision; never more than two. Admins decide; the super admin sees
 *   new appeals and forwards (first priority) or skips them.
 */
export const ADMIN_THRESHOLD = 5;
export const SUPER_THRESHOLD = 50;
export const NO_SKIP_THRESHOLD = 1000;
const BAND = 50;
const DAY = 24 * 60 * 60 * 1000;
export const APPEAL_WINDOW = 30 * DAY;
const MAX_APPEALS = 2;

const iso = (d) => (d ? d.toISOString() : null);
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown item.") });
const reason = z.string().trim().min(10, "Give a reason of at least 10 characters.").max(2000, "Keep the reason under 2000 characters.");
const reportBody = z.object({
  contentId: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown content."),
  lessonId: z.string().max(80).nullish(),
  reason: z.enum(REPORT_REASONS, "Choose a reason."),
  details: z.string().trim().max(500, "Keep the details under 500 characters.").default(""),
});
const actionBody = z.object({ reason });
const forwardBody = z.object({ adminId: z.string().regex(/^[a-f0-9]{24}$/i, "Choose an administrator.") });
const appealBody = z.object({ message: z.string().trim().min(20, "Explain why the content should come back (at least 20 characters).").max(2000, "Keep the appeal under 2000 characters.") });
const decideBody = z.object({ decision: z.enum(["Restore", "Reject"], "Choose Restore or Reject."), reason });

/** Which 50-report band a total is in: 51–100 is 1, 101–150 is 2, and so on. */
const bandOf = (total) => Math.max(0, Math.floor((total - 1) / BAND));
const superSees = (c) => c.total > SUPER_THRESHOLD && (c.total > NO_SKIP_THRESHOLD || bandOf(c.total) > c.superHandledBand);

/** Whether the owner may appeal this removal now, and if not, why and from when. */
export function appealState(content, appeals) {
  const removedByAdmin = content.status === "Removed" && content.removedBy && String(content.removedBy) !== String(content.ownerId);
  if (!removedByAdmin) return { canAppeal: false, why: "Only content an administrator removed can be appealed.", nextAppealAt: null };
  const forThis = appeals.filter((a) => a.removedAt?.getTime() === content.removedAt?.getTime());
  if (forThis.some((a) => a.status === "Pending")) return { canAppeal: false, why: "Your appeal is waiting for a decision.", nextAppealAt: null };
  if (forThis.length >= MAX_APPEALS) return { canAppeal: false, why: "You have used both appeals for this removal.", nextAppealAt: null };
  const now = Date.now();
  if (forThis.length === 0) {
    const closes = content.removedAt.getTime() + APPEAL_WINDOW;
    return now <= closes ? { canAppeal: true, why: null, nextAppealAt: null, closesAt: new Date(closes).toISOString() } : { canAppeal: false, why: "The 30-day appeal window has closed.", nextAppealAt: null };
  }
  const first = forThis[0];
  const opens = first.decidedAt.getTime() + APPEAL_WINDOW;
  return now >= opens ? { canAppeal: true, why: null, nextAppealAt: null } : { canAppeal: false, why: "You can appeal once more, 30 days after the first appeal was decided.", nextAppealAt: new Date(opens).toISOString() };
}

export function moderationRouter({ config }) {
  const router = Router();
  router.use(["/reports", "/moderation", "/appeals"], authenticate(config));
  router.use("/moderation", requireRole("admin"));
  router.use("/content/:id/appeals", authenticate(config));

  /** Admins who moderate; the super admin forwards and skips but never allows or removes. */
  const moderatorOnly = (req, _res, next) => next(req.user.superAdmin ? forbidden("The super admin forwards or skips; an Admin decides.") : undefined);
  const superOnly = (req, _res, next) => next(req.user.superAdmin ? undefined : forbidden("Only the super admin can forward or skip."));
  const names = async (ids) => new Map((await User.find({ _id: { $in: ids.filter(Boolean) } }).select("name")).map((u) => [String(u._id), u.name]));

  /* ---------- Reports ---------- */

  router.post(
    "/reports",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(reportBody, req.body);
      const content = await Content.findOne({ _id: input.contentId, status: "Published", revisionOf: null });
      if (!content) throw new ApiError(404, "NOT_FOUND", "This content is no longer available.");
      if (String(content.ownerId) === String(req.user._id)) throw new ApiError(400, "VALIDATION_ERROR", "You can't report your own content.");
      const lessonId = input.lessonId || null;
      if (lessonId && !(content.sections ?? []).some((s) => (s.lessons ?? []).some((l) => l.id === lessonId))) throw new ApiError(400, "VALIDATION_ERROR", "This lesson is not part of the course.");
      try {
        await Report.create({ userId: req.user._id, contentId: content._id, lessonId, reason: input.reason, details: input.details });
      } catch (error) {
        if (error?.code === 11000) throw new ApiError(409, "ALREADY_REPORTED", "You already reported this. Thank you: our team will review it.");
        throw error;
      }
      const updated = await ModerationCase.findOneAndUpdate({ contentId: content._id }, { $inc: { total: 1, pending: 1 }, $set: { lastReportAt: new Date() } }, { upsert: true, returnDocument: "after" });
      // Tell the people who act, once, at the moment an item crosses their threshold.
      if (updated.pending === ADMIN_THRESHOLD + 1) await notify((await moderatingAdmins()).map((u) => u._id), { category: "content", title: `“${content.title}” was reported ${updated.pending} times`, href: "/admin/reports" });
      if (superSees(updated) && (updated.total - 1 === SUPER_THRESHOLD || updated.total === NO_SKIP_THRESHOLD + 1 || (updated.total - 1) % BAND === 0)) {
        await notify(await superAdminIds(), { category: "content", title: `“${content.title}” has ${updated.total} reports`, href: "/admin/reports" });
      }
      ok(res, { reported: true }, 201);
    }),
  );

  async function caseRows(filter) {
    const cases = await ModerationCase.find(filter);
    const contents = new Map((await Content.find({ _id: { $in: cases.map((c) => c.contentId) } })).map((c) => [String(c._id), c]));
    return cases.map((m) => ({ m, c: contents.get(String(m.contentId)) })).filter((r) => r.c && r.c.status === "Published");
  }

  async function caseView({ m, c }, me, people) {
    const reasons = await Report.aggregate([{ $match: { contentId: m.contentId, reviewedAt: null } }, { $group: { _id: "$reason", n: { $sum: 1 } } }]);
    return {
      id: String(m._id),
      contentId: String(c._id),
      type: c.type,
      title: c.title,
      tutorName: c.tutorName,
      total: m.total,
      pending: m.pending,
      lastReportAt: iso(m.lastReportAt),
      reasons: Object.fromEntries(reasons.map((r) => [r._id, r.n])),
      assignedAdmin: m.assignedAdminId ? { id: String(m.assignedAdminId), name: people.get(String(m.assignedAdminId)) ?? "An administrator" } : null,
      priority: Boolean(me && m.assignedAdminId && String(m.assignedAdminId) === String(me._id)),
      cannotSkip: m.total > NO_SKIP_THRESHOLD,
      lastAction: m.lastAction,
      lastActionReason: m.lastActionReason,
      lastActionAt: iso(m.lastActionAt),
    };
  }

  /** Admins: items over the threshold or forwarded by the super admin, theirs first. The super admin: items over 50 reports. */
  router.get(
    "/moderation/cases",
    handler(async (req, res) => {
      const me = req.user;
      let rows;
      if (me.superAdmin) {
        rows = (await caseRows({ total: { $gt: SUPER_THRESHOLD } })).filter((r) => superSees(r.m)).toSorted((a, b) => b.m.total - a.m.total);
      } else {
        rows = (await caseRows({ $or: [{ pending: { $gt: ADMIN_THRESHOLD } }, { assignedAdminId: { $ne: null } }] })).toSorted((a, b) => {
          const mine = (r) => (r.m.assignedAdminId && String(r.m.assignedAdminId) === String(me._id) ? 2 : r.m.assignedAdminId ? 1 : 0);
          return mine(b) - mine(a) || b.m.pending - a.m.pending;
        });
      }
      const people = await names(rows.map((r) => r.m.assignedAdminId));
      ok(res, { thresholds: { admin: ADMIN_THRESHOLD, superAdmin: SUPER_THRESHOLD, noSkip: NO_SKIP_THRESHOLD }, items: await Promise.all(rows.map((r) => caseView(r, me, people))) });
    }),
  );

  async function loadCase(req) {
    const { id } = parse(idParam, req.params);
    const m = await ModerationCase.findById(id);
    const c = m ? await Content.findById(m.contentId) : null;
    if (!m || !c) throw new ApiError(404, "NOT_FOUND", "This report could not be found.");
    return { m, c };
  }

  router.get(
    "/moderation/cases/:id",
    handler(async (req, res) => {
      const row = await loadCase(req);
      const reports = await Report.find({ contentId: row.m.contentId, reviewedAt: null }).sort({ createdAt: -1 }).limit(50);
      const lessons = new Map((row.c.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => [l.id, l.title])));
      const people = await names([row.m.assignedAdminId]);
      ok(res, {
        ...(await caseView(row, req.user, people)),
        // Reporters stay anonymous to staff, as on YouTube.
        reports: reports.map((r) => ({ id: String(r._id), reason: r.reason, details: r.details, lessonTitle: r.lessonId ? (lessons.get(r.lessonId) ?? null) : null, createdAt: iso(r.createdAt) })),
      });
    }),
  );

  router.post(
    "/moderation/cases/:id/allow",
    moderatorOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { reason: why } = parse(actionBody, req.body);
      const { m, c } = await loadCase(req);
      if (c.status !== "Published") throw new ApiError(409, "INVALID_STATE", "This content is no longer published.");
      const now = new Date();
      await Report.updateMany({ contentId: c._id, reviewedAt: null }, { reviewedAt: now });
      await ModerationCase.updateOne({ _id: m._id }, { pending: 0, assignedAdminId: null, forwardedAt: null, lastAction: "allowed", lastActionReason: why, lastActionBy: req.user._id, lastActionAt: now });
      await recordActivity(req.user._id, `Allowed reported content “${c.title}”: ${why}`);
      ok(res, { allowed: true });
    }),
  );

  router.post(
    "/moderation/cases/:id/remove",
    moderatorOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { reason: why } = parse(actionBody, req.body);
      const { m, c } = await loadCase(req);
      const now = new Date();
      const removed = await Content.findOneAndUpdate({ _id: c._id, status: "Published" }, { previousStatus: "Published", status: "Removed", removedAt: now, removedBy: req.user._id, removalReason: why }, { returnDocument: "after" });
      if (!removed) throw new ApiError(409, "INVALID_STATE", "This content is no longer published.");
      await Report.updateMany({ contentId: c._id, reviewedAt: null }, { reviewedAt: now });
      await ModerationCase.updateOne({ _id: m._id }, { pending: 0, assignedAdminId: null, forwardedAt: null, lastAction: "removed", lastActionReason: why, lastActionBy: req.user._id, lastActionAt: now });
      await notify(c.ownerId, { category: "content", title: `“${c.title}” was removed after reports`, body: `${why} You can appeal from Content within 30 days.`, href: "/studio/content", email: true });
      await recordActivity(req.user._id, `Removed reported content “${c.title}”: ${why}`);
      ok(res, { removed: true });
    }),
  );

  router.post(
    "/moderation/cases/:id/forward",
    superOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { adminId } = parse(forwardBody, req.body);
      const { m, c } = await loadCase(req);
      if (!superSees(m)) throw new ApiError(409, "INVALID_STATE", "This item is not on your dashboard.");
      const admin = (await moderatingAdmins()).find((u) => String(u._id) === adminId);
      if (!admin) throw new ApiError(400, "VALIDATION_ERROR", "Choose an administrator.", { adminId: "Choose an administrator." });
      await ModerationCase.updateOne({ _id: m._id }, { assignedAdminId: admin._id, forwardedAt: new Date(), superHandledBand: bandOf(m.total) });
      await notify(admin._id, { category: "content", title: `First priority from the super admin: “${c.title}” (${m.total} reports)`, href: "/admin/reports", email: true });
      await recordActivity(req.user._id, `Forwarded reported content “${c.title}” to ${admin.name}`);
      ok(res, { forwarded: true });
    }),
  );

  router.post(
    "/moderation/cases/:id/skip",
    superOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { m, c } = await loadCase(req);
      if (m.total > NO_SKIP_THRESHOLD) throw new ApiError(409, "CANNOT_SKIP", `Content with more than ${NO_SKIP_THRESHOLD} reports stays on your dashboard. Forward it to an administrator.`);
      if (!superSees(m)) throw new ApiError(409, "INVALID_STATE", "This item is not on your dashboard.");
      await ModerationCase.updateOne({ _id: m._id }, { superHandledBand: bandOf(m.total) });
      await recordActivity(req.user._id, `Skipped reported content “${c.title}” (left to the administrators)`);
      ok(res, { skipped: true });
    }),
  );

  /** Administrators the super admin can forward to. */
  router.get(
    "/moderation/admins",
    superOnly,
    handler(async (_req, res) => ok(res, { items: (await moderatingAdmins()).map((u) => ({ id: String(u._id), name: u.name })) })),
  );

  /* ---------- Appeals ---------- */

  const appealView = (a, c, me, people) => ({
    id: String(a._id),
    contentId: String(a.contentId),
    title: c?.title ?? "Deleted content",
    type: c?.type ?? null,
    tutorName: c?.tutorName ?? "",
    number: a.number,
    message: a.message,
    status: a.status,
    createdAt: iso(a.createdAt),
    removedAt: iso(a.removedAt),
    removalReason: c?.removalReason ?? null,
    decisionReason: a.decisionReason ?? null,
    decidedAt: iso(a.decidedAt),
    assignedAdmin: a.assignedAdminId ? { id: String(a.assignedAdminId), name: people?.get(String(a.assignedAdminId)) ?? "An administrator" } : null,
    priority: Boolean(me && a.assignedAdminId && String(a.assignedAdminId) === String(me._id)),
  });

  router.get(
    "/content/:id/appeals",
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const c = await Content.findById(id);
      if (!c) throw new ApiError(404, "NOT_FOUND", "The content could not be found.");
      const mine = String(c.ownerId) === String(req.user._id);
      if (!mine && !req.user.roles.includes("admin")) throw forbidden();
      const appeals = await Appeal.find({ contentId: c._id }).sort({ createdAt: 1 });
      ok(res, { ...appealState(c, appeals), items: appeals.map((a) => appealView(a, c)) });
    }),
  );

  router.post(
    "/content/:id/appeals",
    requireCsrf,
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const { message } = parse(appealBody, req.body);
      const c = await Content.findById(id);
      if (!c || String(c.ownerId) !== String(req.user._id)) throw new ApiError(404, "NOT_FOUND", "The content could not be found.");
      const appeals = await Appeal.find({ contentId: c._id }).sort({ createdAt: 1 });
      const state = appealState(c, appeals);
      if (!state.canAppeal) throw new ApiError(409, "CANNOT_APPEAL", state.why);
      const number = appeals.filter((a) => a.removedAt?.getTime() === c.removedAt.getTime()).length + 1;
      let made;
      try {
        made = await Appeal.create({ contentId: c._id, ownerId: c.ownerId, removedAt: c.removedAt, number, message });
      } catch (error) {
        throw error?.code === 11000 ? new ApiError(409, "CANNOT_APPEAL", "Your appeal is waiting for a decision.") : error;
      }
      const staff = [...(await moderatingAdmins()).map((u) => u._id), ...(await superAdminIds())];
      await notify(staff, { category: "content", title: `Appeal ${number} of 2: “${c.title}”`, body: message, href: "/admin/appeals" });
      await recordActivity(req.user._id, `Appealed the removal of “${c.title}”`);
      ok(res, { appeal: appealView(made, c) }, 201);
    }),
  );

  router.get(
    "/moderation/appeals",
    handler(async (req, res) => {
      const me = req.user;
      const filter = me.superAdmin ? { status: "Pending", superHandledAt: null } : { status: "Pending" };
      const rows = await Appeal.find(filter).sort({ createdAt: 1 });
      const contents = new Map((await Content.find({ _id: { $in: rows.map((a) => a.contentId) } })).map((c) => [String(c._id), c]));
      const people = await names(rows.map((a) => a.assignedAdminId));
      const mine = (a) => (a.assignedAdminId && String(a.assignedAdminId) === String(me._id) ? 2 : a.assignedAdminId ? 1 : 0);
      const ordered = me.superAdmin ? rows : rows.toSorted((a, b) => mine(b) - mine(a));
      ok(res, { items: ordered.map((a) => appealView(a, contents.get(String(a.contentId)), me, people)) });
    }),
  );

  async function loadAppeal(req) {
    const { id } = parse(idParam, req.params);
    const a = await Appeal.findById(id);
    if (!a) throw new ApiError(404, "NOT_FOUND", "This appeal could not be found.");
    return a;
  }

  router.post(
    "/moderation/appeals/:id/decide",
    moderatorOnly,
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(decideBody, req.body);
      const a = await loadAppeal(req);
      const now = new Date();
      const claimed = await Appeal.findOneAndUpdate({ _id: a._id, status: "Pending" }, { status: input.decision === "Restore" ? "Restored" : "Rejected", decisionReason: input.reason, decidedBy: req.user._id, decidedAt: now }, { returnDocument: "after" });
      if (!claimed) throw new ApiError(409, "INVALID_STATE", "This appeal was already decided.");
      const c = await Content.findById(a.contentId);
      if (input.decision === "Restore" && c?.status === "Removed") {
        await Content.updateOne({ _id: c._id }, { status: c.previousStatus === "Published" ? "Published" : "Rejected", removedAt: null, removedBy: null, removalReason: null });
      }
      const title = c?.title ?? "your content";
      const restored = input.decision === "Restore";
      const second = claimed.number < MAX_APPEALS && !restored ? " You can appeal once more after 30 days." : "";
      await notify(a.ownerId, { category: "content", title: restored ? `Your appeal was accepted: “${title}” is back` : `Your appeal for “${title}” was rejected`, body: `${input.reason}${second}`, href: "/studio/content", email: true });
      await recordActivity(req.user._id, `${restored ? "Accepted" : "Rejected"} the appeal for “${title}”: ${input.reason}`);
      ok(res, { appeal: appealView(claimed, c) });
    }),
  );

  router.post(
    "/moderation/appeals/:id/forward",
    superOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { adminId } = parse(forwardBody, req.body);
      const a = await loadAppeal(req);
      if (a.status !== "Pending" || a.superHandledAt) throw new ApiError(409, "INVALID_STATE", "This appeal is not on your dashboard.");
      const admin = (await moderatingAdmins()).find((u) => String(u._id) === adminId);
      if (!admin) throw new ApiError(400, "VALIDATION_ERROR", "Choose an administrator.", { adminId: "Choose an administrator." });
      await Appeal.updateOne({ _id: a._id }, { assignedAdminId: admin._id, forwardedAt: new Date(), superHandledAt: new Date() });
      await notify(admin._id, { category: "content", title: "First priority from the super admin: an appeal to decide", href: "/admin/appeals", email: true });
      await recordActivity(req.user._id, `Forwarded an appeal to ${admin.name}`);
      ok(res, { forwarded: true });
    }),
  );

  router.post(
    "/moderation/appeals/:id/skip",
    superOnly,
    requireCsrf,
    handler(async (req, res) => {
      const a = await loadAppeal(req);
      if (a.status !== "Pending" || a.superHandledAt) throw new ApiError(409, "INVALID_STATE", "This appeal is not on your dashboard.");
      await Appeal.updateOne({ _id: a._id }, { superHandledAt: new Date() });
      await recordActivity(req.user._id, "Skipped an appeal (left to the administrators)");
      ok(res, { skipped: true });
    }),
  );

  return router;
}
