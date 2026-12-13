import { readKey, writeKey } from "@/lib/storage/localStore";
import { ApiError } from "../errors";
import { APPEAL_WINDOW_DAYS, CHECKER_LIMIT, REPORT_THRESHOLD, SEVERITY, WARNING_LEVELS, WARNING_LIMIT, isManagedStaff, severityOf, severityRank, warningLevel } from "@/lib/governance";

/*
 * Demo (browser-only) staff governance, reports, appeals and course ratings. Mirrors backend/api routes team.js,
 * moderation.js, reviews.js and the request and warning routes of staff.js (owner's decisions, 2026-12-13; no super admin).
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
const LEVEL_IDS = WARNING_LEVELS.map((l) => l.id);
const LEVEL_PHRASE = { warning: "a warning", serious: "a serious warning", critical: "a critical warning" };

export function createGovernanceApi({ allUsers, notify, activity, review, catalog, learning, patchSubmission, contentCheckers }) {
  const users = () => allUsers();
  const userById = (id) => users().find((u) => u.id === id);
  const adminIds = () => users().filter((u) => u.roles.includes("admin")).map((u) => u.id);
  const requireAdmin = (actor) => (actor?.roles?.includes("admin") ? actor : fail("FORBIDDEN", "Only administrators can do this."));

  /* ---------- Checkers, warnings, requests ---------- */
  const warnings = () => readKey(WARNINGS_KEY, EMPTY);
  const activeList = (checkerId) => warnings().filter((w) => w.checkerId === checkerId && !w.clearedAt);
  const activeWarnings = (checkerId) => activeList(checkerId).length;
  const activePoints = (checkerId) => activeList(checkerId).reduce((n, w) => n + warningLevel(w.level).points, 0);
  const loadOf = (checkerId) => review.listSubmissions().filter((s) => s.status === "WithChecker" && s.checkerId === checkerId).length;
  const requests = () => readKey(REQUESTS_KEY, EMPTY);
  const requestView = (r) => {
    const from = userById(r.fromId);
    return { ...r, from: from ? { id: from.id, name: from.name, email: from.email, role: "checker" } : null };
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
          const points = activePoints(c.id);
          return { id: c.id, name: c.name, email: userById(c.id)?.email ?? "", load, available: load < CHECKER_LIMIT, suspended: false, warnings: activeWarnings(c.id), warningPoints: points, needsDecision: points >= WARNING_LIMIT, reviewed };
        }),
      };
    },
    async checkerWarnings(actor, checkerId) {
      requireAdmin(actor);
      return warnings().filter((w) => w.checkerId === checkerId).toReversed();
    },
    async warnChecker(actor, checkerId, reason, level = "warning") {
      requireAdmin(actor);
      await wait();
      if (!LEVEL_IDS.includes(level)) fail("VALIDATION_ERROR", "Choose the warning level.", { level: "Choose the warning level." });
      const why = needReason(reason);
      const checker = contentCheckers.find((c) => c.id === checkerId);
      if (!checker) fail("NOT_FOUND", "This Content Checker no longer exists.");
      writeKey(WARNINGS_KEY, [...warnings(), { id: newId("w"), checkerId, adminId: actor.id, adminName: actor.name, level, reason: why, createdAt: now(), clearedAt: null, clearReason: null }]);
      const points = activePoints(checkerId);
      notify(checkerId, { category: "account", title: `You received ${LEVEL_PHRASE[level]} from an administrator`, body: why, href: "/checker" });
      activity.record(actor.id, `Gave ${checker.name} ${LEVEL_PHRASE[level]}: ${why}`);
      if (points >= WARNING_LIMIT) notify(adminIds(), { category: "account", title: `${checker.name} has ${points} warning points: decide whether to keep them`, body: why, href: "/admin/staff" });
      return { warnings: activeWarnings(checkerId), warningPoints: points, needsDecision: points >= WARNING_LIMIT };
    },
    async myWarnings(actor) {
      if (!actor?.roles?.includes("checker")) fail("FORBIDDEN", "Only Content Checkers have warnings.");
      return { limit: WARNING_LIMIT, items: warnings().filter((w) => w.checkerId === actor.id).toReversed() };
    },
    async myRequests(actor) {
      if (!isManagedStaff(actor)) fail("FORBIDDEN", "Only Content Checkers send requests to the administrator.");
      return requests().filter((r) => r.fromId === actor.id).toReversed().map(requestView);
    },
    async sendRequest(actor, body) {
      if (!isManagedStaff(actor)) fail("FORBIDDEN", "Only Content Checkers send requests to the administrator.");
      await wait();
      const kind = body?.kind;
      if (!["password", "email"].includes(kind)) fail("VALIDATION_ERROR", "Choose what you need.");
      const message = needReason(body.message, "message");
      if (kind === "email" && !/^\S+@\S+\.\S+$/.test(body.newEmail ?? "")) fail("VALIDATION_ERROR", "Fix the highlighted fields.", { newEmail: "Enter a valid email address." });
      if (requests().some((r) => r.fromId === actor.id && r.kind === kind && r.status === "Pending")) fail("CONFLICT", "You already have a request like this waiting. The administrator will answer it soon.");
      const made = { id: newId("rq"), fromId: actor.id, kind, message, newEmail: kind === "email" ? body.newEmail.trim().toLowerCase() : null, status: "Pending", response: null, createdAt: now(), decidedAt: null };
      writeKey(REQUESTS_KEY, [...requests(), made]);
      const what = `a new ${kind}`;
      notify(adminIds(), { category: "account", title: `${actor.name} asks for ${what}`, body: message, href: "/admin/staff?section=requests" });
      activity.record(actor.id, `Asked the administrator for ${what}`);
      return requestView(made);
    },
  };

  /** The Admin's side of requests and warnings (merged into api.staff). */
  const staffExtras = {
    async requests(actor) {
      requireAdmin(actor);
      return requests()
        .toSorted((a, b) => (a.status === "Pending") - (b.status === "Pending") || a.createdAt.localeCompare(b.createdAt))
        .toReversed()
        .map(requestView);
    },
    async decideRequest(actor, id, { status, response = "" }) {
      requireAdmin(actor);
      await wait();
      if (status === "Declined") needReason(response, "response");
      const found = requests().find((r) => r.id === id);
      if (!found || found.status !== "Pending") fail("CONFLICT", "This request was already answered.");
      const updated = { ...found, status, response: response.trim() || null, decidedAt: now() };
      writeKey(REQUESTS_KEY, requests().map((r) => (r.id === id ? updated : r)));
      notify(found.fromId, { category: "account", title: `Your ${found.kind} request was ${status === "Done" ? "completed" : "declined"}`, body: response, href: "/settings/account" });
      return requestView(updated);
    },
    async warnings(actor, id) {
      requireAdmin(actor);
      return warnings().filter((w) => w.checkerId === id).toReversed();
    },
    async clearWarnings(actor, id, reason) {
      requireAdmin(actor);
      const why = needReason(reason);
      if (!activeWarnings(id)) fail("CONFLICT", "There are no active warnings to clear.");
      writeKey(WARNINGS_KEY, warnings().map((w) => (w.checkerId === id && !w.clearedAt ? { ...w, clearedAt: now(), clearReason: why } : w)));
      notify(id, { category: "account", title: "An administrator cleared your warnings", body: why, href: "/checker" });
    },
    warningCount: (id) => ({ count: activeWarnings(id), points: activePoints(id) }),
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
  const caseView = (m) => {
    const pending = reports().filter((r) => r.contentId === m.contentId && !r.reviewedAt);
    const reasons = pending.reduce((acc, r) => ({ ...acc, [r.reason]: (acc[r.reason] ?? 0) + 1 }), {});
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
      level: severityOf(m.pending, reasons),
      warned: m.warned ?? 0,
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
      const before = cases()[contentId] ?? { contentId, total: 0, pending: 0, warned: 0 };
      setCase(contentId, { ...before, type: item.type, title: item.title, tutorName: item.tutorName, tutorId: item.tutorId, total: before.total + 1, pending: before.pending + 1, lastReportAt: now() });
      const crossed = SEVERITY.find((s) => before.pending + 1 === s.over + 1);
      if (crossed) notify(adminIds(), { category: "content", title: `${crossed.label}: “${item.title}” was reported ${before.pending + 1} times`, href: "/admin/reports" });
    },
    async cases(actor) {
      requireAdmin(actor);
      await wait();
      const items = liveCases()
        .filter((m) => m.pending > REPORT_THRESHOLD)
        .map((m) => caseView(m))
        .toSorted((a, b) => severityRank(b.level) - severityRank(a.level) || b.pending - a.pending);
      const counts = Object.fromEntries(SEVERITY.map((s) => [s.id, items.filter((i) => i.level === s.id).length]));
      return { thresholds: Object.fromEntries(SEVERITY.map((s) => [s.id, s.over])), counts, items };
    },
    async caseDetail(actor, id) {
      requireAdmin(actor);
      const m = cases()[id];
      if (!m) fail("NOT_FOUND", "This report could not be found.");
      const item = published(id);
      const lessons = new Map((item?.sections ?? []).flatMap((s) => (s.lessons ?? []).map((l) => [l.id, l.title])));
      const list = reports().filter((r) => r.contentId === id && !r.reviewedAt).toReversed();
      return { ...caseView(m), reports: list.map((r) => ({ id: r.id, reason: r.reason, details: r.details, lessonTitle: r.lessonId ? (lessons.get(r.lessonId) ?? null) : null, createdAt: r.createdAt })) };
    },
    async allow(actor, id, reason) {
      requireAdmin(actor);
      const why = needReason(reason);
      await wait();
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, lastAction: "allowed", lastActionReason: why, lastActionAt: now() });
      activity.record(actor.id, `Allowed reported content “${cases()[id]?.title}”: ${why}`);
    },
    /** The item stays up; the Tutor is warned with the reason and the reports are closed. */
    async warnTutor(actor, id, reason) {
      requireAdmin(actor);
      const why = needReason(reason);
      await wait();
      const item = published(id);
      if (!item) fail("INVALID_STATE", "This content is no longer published.");
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, warned: (cases()[id]?.warned ?? 0) + 1, lastAction: "warned", lastActionReason: why, lastActionAt: now() });
      const owner = users().find((u) => u.tutorId && u.tutorId === item.tutorId);
      if (owner) notify(owner.id, { category: "content", title: `Warning about “${item.title}” after reports`, body: `${why} Please fix this; content that keeps being reported can be removed.`, href: "/studio/content" });
      activity.record(actor.id, `Warned the Tutor about reported content “${item.title}”: ${why}`);
    },
    async remove(actor, id, reason) {
      requireAdmin(actor);
      const why = needReason(reason);
      await wait();
      const item = published(id);
      if (!item) fail("INVALID_STATE", "This content is no longer published.");
      if (item.submission) patchSubmission(id, { status: "Removed", previousStatus: "Published", removedAt: now(), removedBy: actor.id, removalReason: why });
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, removed: !item.submission, lastAction: "removed", lastActionReason: why, lastActionAt: now() });
      const owner = users().find((u) => u.tutorId && u.tutorId === item.tutorId);
      if (owner) notify(owner.id, { category: "content", title: `“${item.title}” was removed after reports`, body: `${why} You can appeal from Content within 30 days.`, href: "/studio/content" });
      activity.record(actor.id, `Removed reported content “${item.title}”: ${why}`);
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
      const made = { id: newId("ap"), contentId, title: sub.title, type: sub.type, tutorName: sub.tutorName ?? actor.name, number, message: text, status: "Pending", createdAt: now(), removedAt: sub.removedAt, removalReason: sub.removalReason, decisionReason: null, decidedAt: null };
      writeKey(APPEALS_KEY, [...all, made]);
      notify(adminIds(), { category: "content", title: `Appeal ${number} of 2: “${sub.title}”`, body: text, href: "/admin/appeals" });
      return made;
    },
    async appeals(actor) {
      requireAdmin(actor);
      return readKey(APPEALS_KEY, EMPTY).filter((a) => a.status === "Pending");
    },
    async decideAppeal(actor, id, { decision, reason }) {
      requireAdmin(actor);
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
