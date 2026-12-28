import { Router } from "express";
import { z } from "zod";
import { AccountAppeal, Appeal, Content, ModerationCase, REPORT_REASONS, Report, User } from "../models/index.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { restoreAccount } from "../lib/accounts.js";
import { MAX_APPEALS, nextAppeal } from "../lib/appeals.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { adminIdList } from "../lib/staff.js";

/**
 * Reports and appeals, like YouTube (owner's decisions, 2026-12-13; there is no super admin, the Admin decides everything).
 * - Any signed-in learner reports a published video, course or course lesson, once each, with a reason.
 * - Admins see an item once it has 5 unreviewed reports, in lists by count:
 *     Warning: 5 or more reports; Critical: 50 or more; Serious: 100 or more (owner's decision, 2026-12-13).
 * - The Admin may forward an item to a Content Checker for an opinion (allow, warn or remove, with a note), then decides:
 *   allow it (reports are closed), warn the Tutor (the item stays up and the Tutor is told why) or remove it, always with
 *   a reason. If reports pile up again after a decision, the item comes back.
 * - A Tutor appeals a removal: the first appeal within APPEAL_WINDOW of the removal, a second only after the first was
 *   rejected and APPEAL_WINDOW has passed since that decision; never more than two. The Admin restores or keeps it removed.
 */
export const ADMIN_THRESHOLD = 5;
export const SEVERITY = [
  { level: "serious", atLeast: 100 },
  { level: "critical", atLeast: 50 },
  { level: "warning", atLeast: ADMIN_THRESHOLD },
];
const LEVELS = ["warning", "critical", "serious"];
const LEVEL_LABEL = { warning: "Warning", critical: "Critical", serious: "Serious" };
const OPINIONS = ["allow", "warn", "remove"];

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
const appealBody = z.object({ message: z.string().trim().min(20, "Explain why the content should come back (at least 20 characters).").max(2000, "Keep the appeal under 2000 characters.") });
const decideBody = z.object({ decision: z.enum(["Restore", "Reject"], "Choose Restore or Reject."), reason });
const forwardBody = z.object({ checkerId: z.string().regex(/^[a-f0-9]{24}$/i, "Choose a Content Checker."), note: z.string().trim().max(1000, "Keep the note under 1000 characters.").default("") });
const opinionBody = z.object({ recommendation: z.enum(OPINIONS, "Choose allow, warn or remove."), note: reason });

/** The list an item sits in for its number of unreviewed reports: warning (5+), critical (50+) or serious (100+). */
export const severityOf = (pending) => SEVERITY.find((s) => pending >= s.atLeast)?.level ?? null;

/** Whether the owner may appeal this removal now, and if not, why and from when. */
export function appealState(content, appeals) {
  const removedByAdmin = content.status === "Removed" && content.removedBy && String(content.removedBy) !== String(content.ownerId);
  if (!removedByAdmin) return { canAppeal: false, why: "Only content an administrator removed can be appealed.", nextAppealAt: null };
  const forThis = appeals.filter((a) => a.removedAt?.getTime() === content.removedAt?.getTime());
  return nextAppeal(content.removedAt, forThis);
}

export function moderationRouter({ config }) {
  const router = Router();
  router.use(["/reports", "/moderation", "/appeals"], authenticate(config));
  router.use("/moderation", requireRole("admin"));
  router.use("/content/:id/appeals", authenticate(config));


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
      // Tell the Admins once, at the moment an item crosses into each severity level.
      const crossed = SEVERITY.find((s) => updated.pending === s.atLeast);
      if (crossed) {
        await notify(await adminIdList(), { category: "content", title: `${LEVEL_LABEL[crossed.level]}: “${content.title}” was reported ${updated.pending} times`, href: `/admin/reports?tab=${crossed.level}`, email: crossed.level !== "warning" });
      }
      ok(res, { reported: true }, 201);
    }),
  );

  async function caseRows(filter) {
    const cases = await ModerationCase.find(filter);
    const contents = new Map((await Content.find({ _id: { $in: cases.map((c) => c.contentId) } })).map((c) => [String(c._id), c]));
    return cases.map((m) => ({ m, c: contents.get(String(m.contentId)) })).filter((r) => r.c && r.c.status === "Published");
  }

  async function caseView({ m, c }) {
    const rows = await Report.aggregate([{ $match: { contentId: m.contentId, reviewedAt: null } }, { $group: { _id: "$reason", n: { $sum: 1 } } }]);
    const reasons = Object.fromEntries(rows.map((r) => [r._id, r.n]));
    return {
      id: String(m._id),
      contentId: String(c._id),
      type: c.type,
      title: c.title,
      tutorName: c.tutorName,
      total: m.total,
      pending: m.pending,
      lastReportAt: iso(m.lastReportAt),
      reasons,
      level: severityOf(m.pending),
      forwardedTo: m.checkerId ? { id: String(m.checkerId), name: m.checkerName ?? "" } : null,
      forwardedAt: iso(m.forwardedAt),
      forwardNote: m.forwardNote || null,
      opinion: m.opinion?.recommendation ? { recommendation: m.opinion.recommendation, note: m.opinion.note, at: iso(m.opinion.at) } : null,
      warned: m.warned ?? 0,
      lastAction: m.lastAction,
      lastActionReason: m.lastActionReason,
      lastActionAt: iso(m.lastActionAt),
    };
  }

  /** Items with at least ADMIN_THRESHOLD unreviewed reports, most severe first. */
  router.get(
    "/moderation/cases",
    handler(async (_req, res) => {
      const rows = await caseRows({ pending: { $gte: ADMIN_THRESHOLD } });
      const items = await Promise.all(rows.map((r) => caseView(r)));
      const rank = (i) => LEVELS.indexOf(i.level);
      items.sort((a, b) => rank(b) - rank(a) || b.pending - a.pending);
      const counts = Object.fromEntries(LEVELS.map((l) => [l, items.filter((i) => i.level === l).length]));
      ok(res, { thresholds: Object.fromEntries(SEVERITY.map((s) => [s.level, s.atLeast])), counts, items });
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
      ok(res, {
        ...(await caseView(row)),
        // Reporters stay anonymous to staff, as on YouTube.
        reports: reports.map((r) => ({ id: String(r._id), reason: r.reason, details: r.details, lessonTitle: r.lessonId ? (lessons.get(r.lessonId) ?? null) : null, createdAt: iso(r.createdAt) })),
      });
    }),
  );

  /** The Admin asks a Content Checker for an opinion on a reported item; the Admin still decides. */
  router.post(
    "/moderation/cases/:id/forward",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(forwardBody, req.body);
      const { m, c } = await loadCase(req);
      if (c.status !== "Published") throw new ApiError(409, "INVALID_STATE", "This content is no longer published.");
      const checker = await User.findOne({ _id: input.checkerId, roles: "checker", staffRemovedAt: null, suspendedAt: null });
      if (!checker) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields.", { checkerId: "This Content Checker is not available." });
      await ModerationCase.updateOne({ _id: m._id }, { checkerId: checker._id, checkerName: checker.name, forwardedAt: new Date(), forwardNote: input.note || null, opinion: null });
      await notify(checker._id, { category: "content", title: `Give your opinion on reported content: “${c.title}”`, body: input.note || `It has ${m.pending} reports.`, href: "/checker/reports", email: true });
      await recordActivity(req.user._id, `Forwarded reported content “${c.title}” to ${checker.name}`);
      ok(res, await caseView({ m: await ModerationCase.findById(m._id), c }));
    }),
  );

  /** Reported items the Admin forwarded to this Content Checker, with the reports (reporters stay anonymous). */
  router.get(
    "/reports/assigned",
    handler(async (req, res) => {
      if (!req.user.roles.includes("checker")) throw forbidden("Only Content Checkers give opinions on reports.");
      const rows = await caseRows({ checkerId: req.user._id });
      const items = await Promise.all(
        rows.map(async (r) => {
          const reports = await Report.find({ contentId: r.c._id, reviewedAt: null }).sort({ createdAt: -1 }).limit(20);
          return { ...(await caseView(r)), reports: reports.map((x) => ({ id: String(x._id), reason: x.reason, details: x.details, createdAt: iso(x.createdAt) })) };
        }),
      );
      ok(res, { items });
    }),
  );

  router.post(
    "/reports/assigned/:id/opinion",
    requireCsrf,
    handler(async (req, res) => {
      if (!req.user.roles.includes("checker")) throw forbidden("Only Content Checkers give opinions on reports.");
      const input = parse(opinionBody, req.body);
      const { m, c } = await loadCase(req);
      if (String(m.checkerId) !== String(req.user._id)) throw new ApiError(404, "NOT_FOUND", "This report is not assigned to you.");
      await ModerationCase.updateOne({ _id: m._id }, { opinion: { recommendation: input.recommendation, note: input.note, at: new Date() } });
      const label = { allow: "allow it", warn: "warn the Tutor", remove: "remove it" }[input.recommendation];
      await notify(await adminIdList(), { category: "content", title: `${req.user.name} recommends: ${label} (“${c.title}”)`, body: input.note, href: "/admin/reports" });
      await recordActivity(req.user._id, `Recommended to ${label} for reported content “${c.title}”`);
      ok(res, { saved: true });
    }),
  );

  router.post(
    "/moderation/cases/:id/allow",
    requireCsrf,
    handler(async (req, res) => {
      const { reason: why } = parse(actionBody, req.body);
      const { m, c } = await loadCase(req);
      if (c.status !== "Published") throw new ApiError(409, "INVALID_STATE", "This content is no longer published.");
      const now = new Date();
      await Report.updateMany({ contentId: c._id, reviewedAt: null }, { reviewedAt: now });
      await ModerationCase.updateOne({ _id: m._id }, { pending: 0, lastAction: "allowed", lastActionReason: why, lastActionBy: req.user._id, lastActionAt: now, checkerId: null, checkerName: null, forwardedAt: null, forwardNote: null, opinion: null });
      await recordActivity(req.user._id, `Allowed reported content “${c.title}”: ${why}`);
      ok(res, { allowed: true });
    }),
  );

  /** The item stays up; the Tutor is warned with the reason and the reports are closed. */
  router.post(
    "/moderation/cases/:id/warn",
    requireCsrf,
    handler(async (req, res) => {
      const { reason: why } = parse(actionBody, req.body);
      const { m, c } = await loadCase(req);
      if (c.status !== "Published") throw new ApiError(409, "INVALID_STATE", "This content is no longer published.");
      const now = new Date();
      await Report.updateMany({ contentId: c._id, reviewedAt: null }, { reviewedAt: now });
      await ModerationCase.updateOne({ _id: m._id }, { pending: 0, $inc: { warned: 1 }, lastAction: "warned", lastActionReason: why, lastActionBy: req.user._id, lastActionAt: now, checkerId: null, checkerName: null, forwardedAt: null, forwardNote: null, opinion: null });
      await notify(c.ownerId, { category: "content", title: `Warning about “${c.title}” after reports`, body: `${why} Please fix this; content that keeps being reported can be removed.`, href: "/studio/content", email: true });
      await recordActivity(req.user._id, `Warned the Tutor about reported content “${c.title}”: ${why}`);
      ok(res, { warned: true });
    }),
  );

  router.post(
    "/moderation/cases/:id/remove",
    requireCsrf,
    handler(async (req, res) => {
      const { reason: why } = parse(actionBody, req.body);
      const { m, c } = await loadCase(req);
      const now = new Date();
      const removed = await Content.findOneAndUpdate({ _id: c._id, status: "Published" }, { previousStatus: "Published", status: "Removed", removedAt: now, removedBy: req.user._id, removalReason: why }, { returnDocument: "after" });
      if (!removed) throw new ApiError(409, "INVALID_STATE", "This content is no longer published.");
      await Report.updateMany({ contentId: c._id, reviewedAt: null }, { reviewedAt: now });
      await ModerationCase.updateOne({ _id: m._id }, { pending: 0, lastAction: "removed", lastActionReason: why, lastActionBy: req.user._id, lastActionAt: now, checkerId: null, checkerName: null, forwardedAt: null, forwardNote: null, opinion: null });
      await notify(c.ownerId, { category: "content", title: `“${c.title}” was removed after reports`, body: `${why} You can appeal from Content within 30 days. After that it is deleted for good.`, href: "/studio/content", email: true });
      await recordActivity(req.user._id, `Removed reported content “${c.title}”: ${why}`);
      ok(res, { removed: true });
    }),
  );

  /* ---------- Appeals ---------- */

  const appealView = (a, c) => ({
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
      await notify(await adminIdList(), { category: "content", title: `Appeal ${number} of 2: “${c.title}”`, body: message, href: "/admin/appeals" });
      await recordActivity(req.user._id, `Appealed the removal of “${c.title}”`);
      ok(res, { appeal: appealView(made, c) }, 201);
    }),
  );

  /** An appeal for a removed account, in the same list as the content appeals (owner's request, 2026-12-28). */
  const accountAppealView = (a, u, contentCount) => ({
    id: String(a._id),
    kind: "account",
    title: u?.name ?? "Deleted account",
    tutorName: u?.name ?? "",
    email: u?.email ?? "",
    contentCount,
    number: a.number,
    message: a.message,
    status: a.status,
    createdAt: iso(a.createdAt),
    removedAt: iso(a.removedAt),
    removalReason: u?.suspendReason || null,
    suspendedBefore: Boolean(u?.accountRemovedAt && u.suspendedBefore?.at), // accepting leaves that suspension in force
    decisionReason: a.decisionReason ?? null,
    decidedAt: iso(a.decidedAt),
  });

  router.get(
    "/moderation/appeals",
    handler(async (_req, res) => {
      const rows = await Appeal.find({ status: "Pending" }).sort({ createdAt: 1 });
      const accounts = await AccountAppeal.find({ status: "Pending" }).sort({ createdAt: 1 });
      const people = new Map((await User.find({ _id: { $in: accounts.map((a) => a.userId) } })).map((u) => [String(u._id), u]));
      const down = await Promise.all(accounts.map((a) => Content.countDocuments({ ownerId: a.userId, removedWithAccount: true, status: "Removed" })));
      const contents = new Map((await Content.find({ _id: { $in: rows.map((a) => a.contentId) } })).map((c) => [String(c._id), c]));
      const items = [...accounts.map((a, n) => accountAppealView(a, people.get(String(a.userId)), down[n])), ...rows.map((a) => appealView(a, contents.get(String(a.contentId))))];
      ok(res, { items: items.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)) });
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
      const next = restored ? "" : claimed.number < MAX_APPEALS ? " You can appeal once more, 30 to 60 days from now. After that it is deleted for good." : " This was the last appeal. It is deleted for good in 30 days.";
      await notify(a.ownerId, { category: "content", title: restored ? `Your appeal was accepted: “${title}” is back` : `Your appeal for “${title}” was rejected`, body: `${input.reason}${next}`, href: "/studio/content", email: true });
      await recordActivity(req.user._id, `${restored ? "Accepted" : "Rejected"} the appeal for “${title}”: ${input.reason}`);
      ok(res, { appeal: appealView(claimed, c) });
    }),
  );

  /** Accept: the account opens again with the content that came down with it. Reject: it stays closed. */
  router.post(
    "/moderation/account-appeals/:id/decide",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(decideBody, req.body);
      const { id } = parse(idParam, req.params);
      const restored = input.decision === "Restore";
      const claimed = await AccountAppeal.findOneAndUpdate({ _id: id, status: "Pending" }, { status: restored ? "Restored" : "Rejected", decisionReason: input.reason, decidedBy: req.user._id, decidedAt: new Date() }, { returnDocument: "after" });
      if (!claimed) throw (await AccountAppeal.exists({ _id: id })) ? new ApiError(409, "INVALID_STATE", "This appeal was already decided.") : new ApiError(404, "NOT_FOUND", "This appeal could not be found.");
      const contentCount = await Content.countDocuments({ ownerId: claimed.userId, removedWithAccount: true, status: "Removed" });
      // Only the removal this appeal is about is undone; if the account was reopened or removed again meanwhile, it stays as it is.
      const user = (restored && (await restoreAccount(claimed.userId, req.user._id, claimed.removedAt))) || (await User.findById(claimed.userId));
      if (restored && user?.accountRemovedAt) throw new ApiError(409, "CONFLICT", "This account was removed again after this appeal. Refresh the page and look again.");
      const second = claimed.number < MAX_APPEALS && !restored ? " You can appeal once more after 30 days: sign in to see the form." : "";
      await notify(claimed.userId, { category: "account", title: !restored ? "Your appeal for your account was rejected" : user?.suspendedAt ? "Your appeal was accepted: your content is back" : "Your appeal was accepted: your account and content are back", body: `${input.reason}${second}${restored && user?.suspendedAt ? ` Your account is still suspended from before: ${user.suspendReason}` : ""}`, href: "/login", email: true });
      await recordActivity(req.user._id, `${restored ? "Accepted" : "Rejected"} the account appeal of ${user?.name ?? "a Tutor"}: ${input.reason}`);
      ok(res, { appeal: accountAppealView(claimed, user, contentCount) });
    }),
  );

  return router;
}
