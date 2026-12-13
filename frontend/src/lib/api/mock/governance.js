import { readKey, writeKey } from "@/lib/storage/localStore";
import { ApiError } from "../errors";
import { APPEAL_WINDOW_DAYS, CHECKER_LIMIT, MODERATION, WARNING_LIMIT } from "@/lib/governance";

/*
 * Demo (browser-only) staff governance, reports, appeals and course ratings. Mirrors backend/api routes team.js,
 * moderation.js, reviews.js and the request and warning routes of staff.js (owner's decisions, 2026-12-13).
 */
const WARNINGS_KEY = "tutorial-com:mock-warnings";
const REQUESTS_KEY = "tutorial-com:mock-staff-requests";
const REPORTS_KEY = "tutorial-com:mock-reports";
const CASES_KEY = "tutorial-com:mock-moderation";
const APPEALS_KEY = "tutorial-com:mock-appeals";
const RATINGS_KEY = "tutorial-com:mock-course-ratings";
const EMPTY = Object.freeze([]);
const NONE = Object.freeze({});
const DAY = 24 * 60 * 60 * 1000;
const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const now = () => new Date().toISOString();

const fail = (code, message, details) => {
  throw new ApiError(code, message, details);
};
const needReason = (text, field = "reason", min = 10) => {
  const value = typeof text === "string" ? text.trim() : "";
  if (value.length < min) fail("VALIDATION_ERROR", "Fix the highlighted fields.", { [field]: `Give a reason of at least ${min} characters.` });
  return value;
};
const isManagedStaff = (u) => Boolean(u) && !u.superAdmin && (u.roles.includes("admin") || u.roles.includes("checker"));
const bandOf = (total) => Math.max(0, Math.floor((total - 1) / 50));
const superSees = (m) => m.total > MODERATION.superAdmin && (m.total > MODERATION.noSkip || bandOf(m.total) > (m.superHandledBand ?? 0));

export function createGovernanceApi({ allUsers, notify, activity, review, catalog, learning, patchSubmission, contentCheckers }) {
  const users = () => allUsers();
  const userById = (id) => users().find((u) => u.id === id);
  const superIds = () => users().filter((u) => u.superAdmin).map((u) => u.id);
  const moderators = () => users().filter((u) => u.roles.includes("admin") && !u.superAdmin);
  const requireAdmin = (actor) => (actor?.roles?.includes("admin") ? actor : fail("FORBIDDEN", "Only administrators can do this."));
  const requireSuper = (actor) => (actor?.superAdmin ? actor : fail("FORBIDDEN", "Only the super admin can do this."));
  const requireModerator = (actor) => (requireAdmin(actor).superAdmin ? fail("FORBIDDEN", "The super admin forwards or skips; an Admin decides.") : actor);

  /* ---------- Checkers, warnings, requests ---------- */
  const warnings = () => readKey(WARNINGS_KEY, EMPTY);
  const activeWarnings = (checkerId) => warnings().filter((w) => w.checkerId === checkerId && !w.clearedAt).length;
  const loadOf = (checkerId) => review.listSubmissions().filter((s) => s.status === "WithChecker" && s.checkerId === checkerId).length;
  const requests = () => readKey(REQUESTS_KEY, EMPTY);
  const requestView = (r) => {
    const from = userById(r.fromId);
    return { ...r, from: from ? { id: from.id, name: from.name, email: from.email, role: from.roles.includes("admin") ? "admin" : "checker" } : null };
  };

  const team = {
    checkerLoad: loadOf,
    /** Refuses a Checker who is full (CHECKER_LIMIT items). Used by forwarding and reassigning. */
    ensureRoom(checkerId) {
      const checker = contentCheckers.find((c) => c.id === checkerId);
      const load = loadOf(checkerId);
      if (load >= CHECKER_LIMIT) fail("CHECKER_FULL", `${checker?.name ?? "This Checker"} already has ${CHECKER_LIMIT} items to review. Choose another Content Checker.`, { checkerId: `Full (${load}/${CHECKER_LIMIT}).` });
    },
    async listCheckers(actor) {
      requireAdmin(actor);
      await wait();
      return {
        limit: CHECKER_LIMIT,
        warningLimit: WARNING_LIMIT,
        items: contentCheckers.map((c) => {
          const load = loadOf(c.id);
          const reviewed = review.listSubmissions().filter((s) => s.checkerId === c.id && s.reviewedAt).length;
          return { id: c.id, name: c.name, email: userById(c.id)?.email ?? "", load, available: load < CHECKER_LIMIT, suspended: false, warnings: activeWarnings(c.id), reviewed };
        }),
      };
    },
    async checkerWarnings(actor, checkerId) {
      requireAdmin(actor);
      return warnings().filter((w) => w.checkerId === checkerId).toReversed();
    },
    async warnChecker(actor, checkerId, reason) {
      requireAdmin(actor);
      await wait();
      const why = needReason(reason);
      const checker = contentCheckers.find((c) => c.id === checkerId);
      if (!checker) fail("NOT_FOUND", "This Content Checker no longer exists.");
      writeKey(WARNINGS_KEY, [...warnings(), { id: newId("w"), checkerId, adminId: actor.id, adminName: actor.name, reason: why, createdAt: now(), clearedAt: null, clearReason: null }]);
      const active = activeWarnings(checkerId);
      notify(checkerId, { category: "account", title: "You received a warning from an administrator", body: why, href: "/checker" });
      activity.record(actor.id, `Warned ${checker.name}: ${why}`);
      if (active >= WARNING_LIMIT) notify(superIds(), { category: "account", title: `${checker.name} has ${active} warnings: decide whether to keep them`, body: why, href: "/admin/staff" });
      return { warnings: active, needsDecision: active >= WARNING_LIMIT };
    },
    async myWarnings(actor) {
      if (!actor?.roles?.includes("checker")) fail("FORBIDDEN", "Only Content Checkers have warnings.");
      return { limit: WARNING_LIMIT, items: warnings().filter((w) => w.checkerId === actor.id).toReversed() };
    },
    async myRequests(actor) {
      if (!isManagedStaff(actor)) fail("FORBIDDEN", "Only Admins and Content Checkers send requests to the super admin.");
      return requests().filter((r) => r.fromId === actor.id).toReversed().map(requestView);
    },
    async sendRequest(actor, body) {
      if (!isManagedStaff(actor)) fail("FORBIDDEN", "Only Admins and Content Checkers send requests to the super admin.");
      await wait();
      const kind = body?.kind;
      if (!["password", "email", "checkers"].includes(kind)) fail("VALIDATION_ERROR", "Choose what you need.");
      if (kind === "checkers" && !actor.roles.includes("admin")) fail("FORBIDDEN", "Only Admins can ask for more Content Checkers.");
      const message = needReason(body.message, "message");
      const details = {};
      if (kind === "email" && !/^\S+@\S+\.\S+$/.test(body.newEmail ?? "")) details.newEmail = "Enter a valid email address.";
      const count = Number(body.count);
      if (kind === "checkers" && !(Number.isInteger(count) && count >= 1 && count <= 20)) details.count = "Ask for 1 to 20 Checkers.";
      if (Object.keys(details).length) fail("VALIDATION_ERROR", "Fix the highlighted fields.", details);
      if (requests().some((r) => r.fromId === actor.id && r.kind === kind && r.status === "Pending")) fail("CONFLICT", "You already have a request like this waiting. The super admin will answer it soon.");
      const made = { id: newId("rq"), fromId: actor.id, kind, message, newEmail: kind === "email" ? body.newEmail.trim().toLowerCase() : null, count: kind === "checkers" ? count : null, status: "Pending", response: null, createdAt: now(), decidedAt: null };
      writeKey(REQUESTS_KEY, [...requests(), made]);
      const what = kind === "checkers" ? `${count} more Content Checker${count === 1 ? "" : "s"}` : `a new ${kind}`;
      notify(superIds(), { category: "account", title: `${actor.name} asks for ${what}`, body: message, href: "/admin/staff" });
      activity.record(actor.id, `Asked the super admin for ${what}`);
      return requestView(made);
    },
  };

  /** The super admin's side of requests and warnings (merged into api.staff). */
  const staffExtras = {
    async requests(actor) {
      requireSuper(actor);
      return requests()
        .toSorted((a, b) => (a.status === "Pending") - (b.status === "Pending") || a.createdAt.localeCompare(b.createdAt))
        .toReversed()
        .map(requestView);
    },
    async decideRequest(actor, id, { status, response = "" }) {
      requireSuper(actor);
      await wait();
      if (status === "Declined") needReason(response, "response");
      const found = requests().find((r) => r.id === id);
      if (!found || found.status !== "Pending") fail("CONFLICT", "This request was already answered.");
      const updated = { ...found, status, response: response.trim() || null, decidedAt: now() };
      writeKey(REQUESTS_KEY, requests().map((r) => (r.id === id ? updated : r)));
      notify(found.fromId, { category: "account", title: `Your ${found.kind === "checkers" ? "more Content Checkers" : found.kind} request was ${status === "Done" ? "completed" : "declined"}`, body: response, href: "/settings/account" });
      return requestView(updated);
    },
    async warnings(actor, id) {
      requireSuper(actor);
      return warnings().filter((w) => w.checkerId === id).toReversed();
    },
    async clearWarnings(actor, id, reason) {
      requireSuper(actor);
      const why = needReason(reason);
      if (!activeWarnings(id)) fail("CONFLICT", "There are no active warnings to clear.");
      writeKey(WARNINGS_KEY, warnings().map((w) => (w.checkerId === id && !w.clearedAt ? { ...w, clearedAt: now(), clearReason: why } : w)));
      notify(id, { category: "account", title: "The super admin cleared your warnings", body: why, href: "/checker" });
    },
    warningCount: activeWarnings,
  };

  /* ---------- Reports and moderation ---------- */
  const reports = () => readKey(REPORTS_KEY, EMPTY);
  const cases = () => readKey(CASES_KEY, NONE);
  const setCase = (contentId, patch) => writeKey(CASES_KEY, { ...cases(), [contentId]: { ...cases()[contentId], ...patch } });
  /** A published item by id: a Tutor's published submission or a demo catalog course. */
  function published(contentId) {
    const sub = review.listSubmissions().find((s) => s.id === contentId && s.status === "Published" && !s.revisionOf);
    if (sub) return { id: sub.id, type: sub.type, title: sub.title, tutorId: sub.tutorId, tutorName: sub.tutorName ?? "", sections: sub.sections ?? [], submission: true };
    const course = catalog.getCourse(contentId);
    if (course && !cases()[contentId]?.removed) return { id: course.id, type: "Course", title: course.title, tutorId: course.tutorId, tutorName: course.tutor?.name ?? "", sections: course.sections ?? [], submission: false };
    return null;
  }
  const caseView = (m, actor) => {
    const pending = reports().filter((r) => r.contentId === m.contentId && !r.reviewedAt);
    const reasons = pending.reduce((acc, r) => ({ ...acc, [r.reason]: (acc[r.reason] ?? 0) + 1 }), {});
    const assigned = m.assignedAdminId ? userById(m.assignedAdminId) : null;
    return {
      id: m.contentId,
      contentId: m.contentId,
      type: m.type,
      title: m.title,
      tutorName: m.tutorName,
      total: m.total,
      pending: m.pending,
      lastReportAt: m.lastReportAt ?? null,
      reasons,
      assignedAdmin: assigned ? { id: assigned.id, name: assigned.name } : null,
      priority: Boolean(actor && m.assignedAdminId === actor.id),
      cannotSkip: m.total > MODERATION.noSkip,
      lastAction: m.lastAction ?? null,
      lastActionReason: m.lastActionReason ?? null,
      lastActionAt: m.lastActionAt ?? null,
    };
  };
  const liveCases = () => Object.values(cases()).filter((m) => !m.removed && published(m.contentId));

  const moderation = {
    async report(actor, { contentId, lessonId = null, reason, details = "" }) {
      if (!actor) fail("UNAUTHENTICATED", "Sign in to report content.");
      await wait();
      const item = published(contentId);
      if (!item) fail("NOT_FOUND", "This content is no longer available.");
      if (actor.tutorId && actor.tutorId === item.tutorId) fail("VALIDATION_ERROR", "You can't report your own content.");
      if (!reason) fail("VALIDATION_ERROR", "Choose a reason.", { reason: "Choose a reason." });
      if (reports().some((r) => r.userId === actor.id && r.contentId === contentId && (r.lessonId ?? null) === (lessonId ?? null))) fail("ALREADY_REPORTED", "You already reported this. Thank you: our team will review it.");
      writeKey(REPORTS_KEY, [...reports(), { id: newId("rp"), userId: actor.id, contentId, lessonId: lessonId ?? null, reason, details: String(details).trim().slice(0, 500), createdAt: now(), reviewedAt: null }]);
      const before = cases()[contentId] ?? { contentId, total: 0, pending: 0, superHandledBand: 0 };
      setCase(contentId, { ...before, type: item.type, title: item.title, tutorName: item.tutorName, tutorId: item.tutorId, total: before.total + 1, pending: before.pending + 1, lastReportAt: now() });
      if (before.pending + 1 === MODERATION.admin + 1) notify(moderators().map((u) => u.id), { category: "content", title: `“${item.title}” was reported ${before.pending + 1} times`, href: "/admin/reports" });
    },
    async cases(actor) {
      requireAdmin(actor);
      await wait();
      const rows = actor.superAdmin
        ? liveCases().filter(superSees).toSorted((a, b) => b.total - a.total)
        : liveCases()
            .filter((m) => m.pending > MODERATION.admin || m.assignedAdminId)
            .toSorted((a, b) => (b.assignedAdminId === actor.id) - (a.assignedAdminId === actor.id) || b.pending - a.pending);
      return { thresholds: MODERATION, items: rows.map((m) => caseView(m, actor)) };
    },
    async caseDetail(actor, id) {
      requireAdmin(actor);
      const m = cases()[id];
      if (!m) fail("NOT_FOUND", "This report could not be found.");
      const item = published(id);
      const lessons = new Map((item?.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => [l.id, l.title])));
      const list = reports().filter((r) => r.contentId === id && !r.reviewedAt).toReversed();
      return { ...caseView(m, actor), reports: list.map((r) => ({ id: r.id, reason: r.reason, details: r.details, lessonTitle: r.lessonId ? (lessons.get(r.lessonId) ?? null) : null, createdAt: r.createdAt })) };
    },
    async allow(actor, id, reason) {
      requireModerator(actor);
      const why = needReason(reason);
      await wait();
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, assignedAdminId: null, lastAction: "allowed", lastActionReason: why, lastActionAt: now() });
      activity.record(actor.id, `Allowed reported content “${cases()[id]?.title}”: ${why}`);
    },
    async remove(actor, id, reason) {
      requireModerator(actor);
      const why = needReason(reason);
      await wait();
      const item = published(id);
      if (!item) fail("INVALID_STATE", "This content is no longer published.");
      if (item.submission) patchSubmission(id, { status: "Removed", previousStatus: "Published", removedAt: now(), removedBy: actor.id, removalReason: why });
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, assignedAdminId: null, removed: !item.submission, lastAction: "removed", lastActionReason: why, lastActionAt: now() });
      const owner = users().find((u) => u.tutorId && u.tutorId === item.tutorId);
      if (owner) notify(owner.id, { category: "content", title: `“${item.title}” was removed after reports`, body: `${why} You can appeal from Content within 30 days.`, href: "/studio/content" });
      activity.record(actor.id, `Removed reported content “${item.title}”: ${why}`);
    },
    async admins(actor) {
      requireSuper(actor);
      return moderators().map((u) => ({ id: u.id, name: u.name }));
    },
    async forward(actor, id, adminId) {
      requireSuper(actor);
      const m = cases()[id];
      if (!m || !superSees(m)) fail("INVALID_STATE", "This item is not on your dashboard.");
      const admin = moderators().find((u) => u.id === adminId);
      if (!admin) fail("VALIDATION_ERROR", "Choose an administrator.", { adminId: "Choose an administrator." });
      setCase(id, { assignedAdminId: admin.id, superHandledBand: bandOf(m.total) });
      notify(admin.id, { category: "content", title: `First priority from the super admin: “${m.title}” (${m.total} reports)`, href: "/admin/reports" });
    },
    async skip(actor, id) {
      requireSuper(actor);
      const m = cases()[id];
      if (m?.total > MODERATION.noSkip) fail("CANNOT_SKIP", `Content with more than ${MODERATION.noSkip} reports stays on your dashboard. Forward it to an administrator.`);
      if (!m || !superSees(m)) fail("INVALID_STATE", "This item is not on your dashboard.");
      setCase(id, { superHandledBand: bandOf(m.total) });
    },

    /* Appeals */
    appealState(submission, list) {
      const byAdmin = submission?.status === "Removed" && submission.removedBy && userById(submission.removedBy)?.roles?.includes("admin") && userById(submission.removedBy)?.tutorId !== submission.tutorId;
      if (!byAdmin) return { canAppeal: false, why: "Only content an administrator removed can be appealed.", nextAppealAt: null };
      const forThis = list.filter((a) => a.removedAt === submission.removedAt);
      if (forThis.some((a) => a.status === "Pending")) return { canAppeal: false, why: "Your appeal is waiting for a decision.", nextAppealAt: null };
      if (forThis.length >= 2) return { canAppeal: false, why: "You have used both appeals for this removal.", nextAppealAt: null };
      const t = Date.now();
      if (!forThis.length) {
        const closes = new Date(submission.removedAt).getTime() + APPEAL_WINDOW_DAYS * DAY;
        return t <= closes ? { canAppeal: true, why: null, nextAppealAt: null, closesAt: new Date(closes).toISOString() } : { canAppeal: false, why: "The 30-day appeal window has closed.", nextAppealAt: null };
      }
      const opens = new Date(forThis[0].decidedAt).getTime() + APPEAL_WINDOW_DAYS * DAY;
      return t >= opens ? { canAppeal: true, why: null, nextAppealAt: null } : { canAppeal: false, why: "You can appeal once more, 30 days after the first appeal was decided.", nextAppealAt: new Date(opens).toISOString() };
    },
    async contentAppeals(actor, contentId) {
      const sub = review.getSubmission(contentId);
      if (!sub) fail("NOT_FOUND", "The content could not be found.");
      const list = readKey(APPEALS_KEY, EMPTY).filter((a) => a.contentId === contentId);
      return { ...moderation.appealState(sub, list), items: list };
    },
    async appeal(actor, contentId, message) {
      await wait();
      const sub = review.getSubmission(contentId);
      if (!sub || sub.tutorId !== actor?.tutorId) fail("NOT_FOUND", "The content could not be found.");
      const text = needReason(message, "message", 20);
      const all = readKey(APPEALS_KEY, EMPTY);
      const state = moderation.appealState(sub, all.filter((a) => a.contentId === contentId));
      if (!state.canAppeal) fail("CANNOT_APPEAL", state.why);
      const number = all.filter((a) => a.contentId === contentId && a.removedAt === sub.removedAt).length + 1;
      const made = { id: newId("ap"), contentId, title: sub.title, type: sub.type, tutorName: sub.tutorName ?? actor.name, number, message: text, status: "Pending", createdAt: now(), removedAt: sub.removedAt, removalReason: sub.removalReason, decisionReason: null, decidedAt: null, assignedAdminId: null, superHandledAt: null };
      writeKey(APPEALS_KEY, [...all, made]);
      notify([...moderators().map((u) => u.id), ...superIds()], { category: "content", title: `Appeal ${number} of 2: “${sub.title}”`, body: text, href: "/admin/appeals" });
      return made;
    },
    async appeals(actor) {
      requireAdmin(actor);
      const pending = readKey(APPEALS_KEY, EMPTY).filter((a) => a.status === "Pending" && (!actor.superAdmin || !a.superHandledAt));
      const ordered = actor.superAdmin ? pending : pending.toSorted((a, b) => (b.assignedAdminId === actor.id) - (a.assignedAdminId === actor.id));
      return ordered.map((a) => {
        const assigned = a.assignedAdminId ? userById(a.assignedAdminId) : null;
        return { ...a, assignedAdmin: assigned ? { id: assigned.id, name: assigned.name } : null, priority: a.assignedAdminId === actor.id };
      });
    },
    async decideAppeal(actor, id, { decision, reason }) {
      requireModerator(actor);
      const why = needReason(reason);
      await wait();
      const all = readKey(APPEALS_KEY, EMPTY);
      const found = all.find((a) => a.id === id);
      if (!found || found.status !== "Pending") fail("INVALID_STATE", "This appeal was already decided.");
      const restored = decision === "Restore";
      writeKey(APPEALS_KEY, all.map((a) => (a.id === id ? { ...a, status: restored ? "Restored" : "Rejected", decisionReason: why, decidedAt: now() } : a)));
      const sub = review.getSubmission(found.contentId);
      if (restored && sub?.status === "Removed") patchSubmission(sub.id, { status: sub.previousStatus === "Published" ? "Published" : "Rejected", removedAt: null, removedBy: null, removalReason: null });
      const owner = users().find((u) => u.tutorId && u.tutorId === sub?.tutorId);
      if (owner) notify(owner.id, { category: "content", title: restored ? `Your appeal was accepted: “${found.title}” is back` : `Your appeal for “${found.title}” was rejected`, body: why, href: "/studio/content" });
      activity.record(actor.id, `${restored ? "Accepted" : "Rejected"} the appeal for “${found.title}”: ${why}`);
    },
    async forwardAppeal(actor, id, adminId) {
      requireSuper(actor);
      const admin = moderators().find((u) => u.id === adminId);
      if (!admin) fail("VALIDATION_ERROR", "Choose an administrator.", { adminId: "Choose an administrator." });
      writeKey(APPEALS_KEY, readKey(APPEALS_KEY, EMPTY).map((a) => (a.id === id ? { ...a, assignedAdminId: admin.id, superHandledAt: now() } : a)));
      notify(admin.id, { category: "content", title: "First priority from the super admin: an appeal to decide", href: "/admin/appeals" });
    },
    async skipAppeal(actor, id) {
      requireSuper(actor);
      writeKey(APPEALS_KEY, readKey(APPEALS_KEY, EMPTY).map((a) => (a.id === id ? { ...a, superHandledAt: now() } : a)));
    },
  };

  /* ---------- Course ratings ---------- */
  const ratings = () => readKey(RATINGS_KEY, NONE);
  const lessonIdsOf = (course) => (course?.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => l.id));
  const finished = (userId, courseId) => {
    const ids = lessonIdsOf(catalog.getCourse(courseId));
    const done = new Set(learning.getMyLearning(userId).enrollments?.[courseId]?.completedLessonIds ?? []);
    return ids.length > 0 && ids.every((id) => done.has(id));
  };
  const summaryCache = new Map();
  const courseReviews = {
    /** Public summary (synchronous in the demo); the HTTP adapter gets it on the course itself. */
    summary(courseId) {
      const rows = Object.values(ratings()[courseId] ?? NONE);
      const key = `${courseId}:${rows.length}:${rows.map((r) => r.rating).join("")}`;
      if (!summaryCache.has(key)) summaryCache.set(key, { average: rows.length ? Math.round((rows.reduce((n, r) => n + r.rating, 0) / rows.length) * 10) / 10 : 0, count: rows.length });
      return summaryCache.get(key);
    },
    async mine(actor, courseId) {
      const review = ratings()[courseId]?.[actor.id] ?? null;
      return { eligible: finished(actor.id, courseId), review: review ? { rating: review.rating, comment: review.comment, updatedAt: review.updatedAt } : null };
    },
    async save(actor, courseId, { rating, comment = "" }) {
      await wait();
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail("VALIDATION_ERROR", "Choose 1 to 5 stars.", { rating: "Choose 1 to 5 stars." });
      const course = catalog.getCourse(courseId);
      if (course && actor.tutorId && course.tutorId === actor.tutorId) fail("FORBIDDEN", "You can't rate your own course.");
      if (!finished(actor.id, courseId)) fail("NOT_FINISHED", "Finish every lesson of the course to rate it.");
      const text = String(comment).trim();
      if (text.length > 1000) fail("VALIDATION_ERROR", "Keep the comment under 1000 characters.", { comment: "Keep the comment under 1000 characters." });
      const all = ratings();
      writeKey(RATINGS_KEY, { ...all, [courseId]: { ...all[courseId], [actor.id]: { rating, comment: text, name: actor.name, updatedAt: now() } } });
      return { review: { rating, comment: text }, rating: courseReviews.summary(courseId) };
    },
    async list(actor, courseId) {
      const course = catalog.getCourse(courseId);
      if (!actor?.roles?.includes("admin") && !(actor?.tutorId && course?.tutorId === actor.tutorId)) fail("FORBIDDEN", "Only the course's Tutor and the administrators read the comments.");
      const rows = Object.entries(ratings()[courseId] ?? NONE).map(([id, r]) => ({ id, ...r })).toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const { average, count } = courseReviews.summary(courseId);
      return { title: course?.title ?? "", average, count, distribution: [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r.rating === n).length), items: rows };
    },
  };

  return { team, staffExtras, moderation, courseReviews };
}
