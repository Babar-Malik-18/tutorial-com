import { readKey, writeKey } from "@/lib/storage/localStore";
import { ApiError } from "../errors";
import { APPEAL_WINDOW_DAYS, CHECKER_LIMIT, reviewWeight, OPINIONS, REPORT_THRESHOLD, SEVERITY, WARNING_LIMIT, isManagedStaff, opinionLabel, severityOf, severityRank, warningStage } from "@/lib/governance";
import { SUSPENSIONS_KEY, suspensions } from "./finance";

/*
 * Demo (browser-only) staff governance, reports, appeals and course ratings. Mirrors backend/api routes team.js,
 * moderation.js, reviews.js and the request and warning routes of staff.js (owner's decisions, 2026-12-13; no super admin).
 */
const WARNINGS_KEY = "tutorial-com:mock-warnings";
const REQUESTS_KEY = "tutorial-com:mock-staff-requests";
const REPORTS_KEY = "tutorial-com:mock-reports";
const CASES_KEY = "tutorial-com:mock-moderation";
const APPEALS_KEY = "tutorial-com:mock-appeals";
const ACCOUNT_APPEALS_KEY = "tutorial-com:mock-account-appeals";
const UP = ["Submitted", "WithChecker", "AwaitingAdmin", "Published"];
const RATINGS_KEY = "tutorial-com:mock-course-ratings";
const EMPTY = Object.freeze([]);
const NONE = Object.freeze({});
const DAY = 24 * 60 * 60 * 1000;
const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const now = () => new Date().toISOString();
/** The date `count` appeal windows after a removal or decision: when removed content is deleted for good (backend/api lib/appeals.js). */
export const appealWindowsAfter = (at, count = 1) => new Date(new Date(at).getTime() + count * APPEAL_WINDOW_DAYS * DAY).toISOString();

const fail = (code, message, details) => {
  throw new ApiError(code, message, details);
};
const needReason = (text, field = "reason", min = 10) => {
  const value = typeof text === "string" ? text.trim() : "";
  if (value.length < min) fail("VALIDATION_ERROR", "Fix the highlighted fields.", { [field]: `Give a reason of at least ${min} characters.` });
  return value;
};
const UNFORWARD = Object.freeze({ checkerId: null, forwardedAt: null, forwardNote: null, opinion: null });
const STAGE_PHRASE = { warning: "a warning", critical: "a critical warning (2nd)", serious: "a serious warning (3rd)", suspended: "a 4th warning and your account is suspended" };

export function createGovernanceApi({ allUsers, notify, activity, review, catalog, learning, patchSubmission, contentCheckers }) {
  const users = () => allUsers();
  const userById = (id) => users().find((u) => u.id === id);
  const adminIds = () => users().filter((u) => u.roles.includes("admin")).map((u) => u.id);
  const requireAdmin = (actor) => (actor?.roles?.includes("admin") ? actor : fail("FORBIDDEN", "Only administrators can do this."));

  /* ---------- Checkers, warnings, requests ---------- */
  const warnings = () => readKey(WARNINGS_KEY, EMPTY);
  const activeList = (checkerId) => warnings().filter((w) => w.checkerId === checkerId && !w.clearedAt);
  const activeWarnings = (checkerId) => activeList(checkerId).length;
  /** The 4th active warning suspends the Checker; their reviews go back to Submitted. Below 4 the suspension is lifted. */
  const suspendForWarnings = (checkerId) => {
    review.listSubmissions().filter((s) => s.status === "WithChecker" && s.checkerId === checkerId).forEach((s) => patchSubmission(s.id, { status: "Submitted", checkerId: null }));
    writeKey(SUSPENSIONS_KEY, { ...suspensions(), [checkerId]: { suspendedAt: now(), suspendReason: `Suspended automatically after ${WARNING_LIMIT} warnings`, warningSuspended: true } });
  };
  const liftWarningSuspension = (checkerId) => {
    const held = suspensions()[checkerId];
    if (!held?.warningSuspended || activeWarnings(checkerId) >= WARNING_LIMIT) return false;
    const { [checkerId]: _gone, ...rest } = suspensions();
    writeKey(SUSPENSIONS_KEY, rest);
    return true;
  };
  /** What a Checker is reviewing now: a video takes 1 of the limit, a course one per lesson (owner's decision, 2026-12-15). */
  const workOf = (checkerId, exceptId = null) => {
    const items = review.listSubmissions().filter((s) => s.status === "WithChecker" && s.checkerId === checkerId && s.id !== exceptId);
    const load = items.reduce((n, s) => n + reviewWeight(s), 0);
    const courses = items.filter((s) => s.type === "Course").length;
    return { load, courses, videos: items.length - courses, courseFull: courses > 0 && load >= CHECKER_LIMIT };
  };
  const loadOf = (checkerId) => workOf(checkerId).load;
  const requests = () => readKey(REQUESTS_KEY, EMPTY);
  const requestView = (r) => {
    const from = userById(r.fromId);
    return { ...r, from: from ? { id: from.id, name: from.name, email: from.email, role: "checker" } : null };
  };

  const team = {
    checkerLoad: loadOf,
    checkerWork: workOf,
    /** Refuses a Checker without room for this item. Used by forwarding and reassigning (the item itself is not counted twice). */
    ensureRoom(checkerId, item) {
      const checker = contentCheckers.find((c) => c.id === checkerId);
      const work = workOf(checkerId, item?.id);
      const need = reviewWeight(item);
      if (work.load + need <= CHECKER_LIMIT) return;
      const busy = work.courseFull ? `${checker?.name ?? "This Checker"} is reviewing a course` : `${checker?.name ?? "This Checker"} is using ${work.load} of ${CHECKER_LIMIT}`;
      fail("CHECKER_FULL", `${busy}. This item needs ${need} of ${CHECKER_LIMIT}. Choose another Content Checker, or wait until a review comes back.`, { checkerId: `${busy} (${work.load}/${CHECKER_LIMIT}).` });
    },
    async listCheckers(actor) {
      requireAdmin(actor);
      await wait();
      return {
        limit: CHECKER_LIMIT,
        warningLimit: WARNING_LIMIT,
        items: contentCheckers.map((c) => {
          const work = workOf(c.id);
          const load = work.load;
          const reviewed = review.listSubmissions().filter((s) => s.checkerId === c.id && s.reviewedAt).length;
          const count = activeWarnings(c.id);
          const suspended = Boolean(suspensions()[c.id]);
          return { id: c.id, name: c.name, email: userById(c.id)?.email ?? "", ...work, available: !suspended && load < CHECKER_LIMIT, suspended, warnings: count, warningStage: warningStage(count).id, reviewed };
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
      const count = activeWarnings(checkerId) + 1;
      if (count > WARNING_LIMIT) fail("CONFLICT", "This Checker is already suspended for warnings. Remove a warning or decide on the Staff page.");
      const stage = warningStage(count).id;
      writeKey(WARNINGS_KEY, [...warnings(), { id: newId("w"), checkerId, adminId: actor.id, adminName: actor.name, level: stage, reason: why, createdAt: now(), clearedAt: null, clearReason: null }]);
      activity.record(actor.id, `Gave ${checker.name} ${STAGE_PHRASE[stage]}: ${why}`);
      if (stage === "suspended") {
        suspendForWarnings(checkerId);
        notify(checkerId, { category: "account", title: "Your account is suspended after 4 warnings", body: why });
        notify(adminIds(), { category: "account", title: `${checker.name} was suspended after ${WARNING_LIMIT} warnings`, body: "Their reviews went back to Submitted. Remove a warning to lift the suspension, or remove them from staff.", href: `/admin/staff?member=${checkerId}` });
      } else {
        notify(checkerId, { category: "account", title: `You received ${STAGE_PHRASE[stage]} from an administrator`, body: why, href: "/checker" });
      }
      return { warnings: count, warningStage: stage, suspended: stage === "suspended" };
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
      const lifted = liftWarningSuspension(id);
      notify(id, { category: "account", title: lifted ? "An administrator cleared your warnings and lifted your suspension" : "An administrator cleared your warnings", body: why, href: "/checker" });
    },
    /** Removes one warning: the stage goes down one step, and below 4 a warning suspension is lifted. */
    async removeWarning(actor, id, warningId, reason) {
      requireAdmin(actor);
      const why = needReason(reason);
      await wait();
      const found = warnings().find((w) => w.id === warningId && w.checkerId === id && !w.clearedAt);
      if (!found) fail("CONFLICT", "This warning was already removed.");
      writeKey(WARNINGS_KEY, warnings().map((w) => (w.id === warningId ? { ...w, clearedAt: now(), clearReason: why } : w)));
      const lifted = liftWarningSuspension(id);
      activity.record(actor.id, `Removed a warning from ${userById(id)?.name ?? "a Checker"}: ${why}`);
      notify(id, { category: "account", title: lifted ? "A warning was removed and your suspension was lifted" : "An administrator removed one of your warnings", body: why, href: "/checker" });
    },
    warningCount: (id) => ({ count: activeWarnings(id), stage: warningStage(activeWarnings(id)).id, warningSuspended: Boolean(suspensions()[id]?.warningSuspended) }),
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
      level: severityOf(m.pending),
      forwardedTo: m.checkerId ? { id: m.checkerId, name: userById(m.checkerId)?.name ?? "" } : null,
      forwardedAt: m.forwardedAt ?? null,
      forwardNote: m.forwardNote ?? null,
      opinion: m.opinion ?? null,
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
      const crossed = SEVERITY.find((s) => before.pending + 1 === s.atLeast);
      if (crossed) notify(adminIds(), { category: "content", title: `${crossed.label}: “${item.title}” was reported ${before.pending + 1} times`, href: `/admin/reports?tab=${crossed.id}` });
    },
    async cases(actor) {
      requireAdmin(actor);
      await wait();
      const items = liveCases()
        .filter((m) => m.pending >= REPORT_THRESHOLD)
        .map((m) => caseView(m))
        .toSorted((a, b) => severityRank(b.level) - severityRank(a.level) || b.pending - a.pending);
      const counts = Object.fromEntries(SEVERITY.map((s) => [s.id, items.filter((i) => i.level === s.id).length]));
      return { thresholds: Object.fromEntries(SEVERITY.map((s) => [s.id, s.atLeast])), counts, items };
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
    /** The Admin asks a Content Checker for an opinion; the Admin still decides. */
    async forward(actor, id, { checkerId, note = "" } = {}) {
      requireAdmin(actor);
      await wait();
      const m = cases()[id];
      if (!m || !published(id)) fail("INVALID_STATE", "This content is no longer published.");
      const checker = contentCheckers.find((c) => c.id === checkerId);
      if (!checker || suspensions()[checkerId]) fail("VALIDATION_ERROR", "Fix the highlighted fields.", { checkerId: "This Content Checker is not available." });
      setCase(id, { checkerId, forwardedAt: now(), forwardNote: String(note).trim() || null, opinion: null });
      notify(checkerId, { category: "content", title: `Give your opinion on reported content: “${m.title}”`, body: String(note).trim() || `It has ${m.pending} reports.`, href: "/checker/reports" });
      activity.record(actor.id, `Forwarded reported content “${m.title}” to ${checker.name}`);
      return caseView(cases()[id]);
    },
    async assigned(actor) {
      if (!actor?.roles?.includes("checker")) fail("FORBIDDEN", "Only Content Checkers give opinions on reports.");
      return liveCases()
        .filter((m) => m.checkerId === actor.id)
        .map((m) => ({ ...caseView(m), reports: reports().filter((r) => r.contentId === m.contentId && !r.reviewedAt).toReversed().slice(0, 20).map((r) => ({ id: r.id, reason: r.reason, details: r.details, createdAt: r.createdAt })) }));
    },
    async giveOpinion(actor, id, { recommendation, note } = {}) {
      if (!actor?.roles?.includes("checker")) fail("FORBIDDEN", "Only Content Checkers give opinions on reports.");
      await wait();
      if (!OPINIONS.some((o) => o.id === recommendation)) fail("VALIDATION_ERROR", "Choose allow, warn or remove.", { recommendation: "Choose allow, warn or remove." });
      const why = needReason(note, "note");
      const m = cases()[id];
      if (!m || m.checkerId !== actor.id) fail("NOT_FOUND", "This report is not assigned to you.");
      setCase(id, { opinion: { recommendation, note: why, at: now() } });
      notify(adminIds(), { category: "content", title: `${actor.name} recommends: ${opinionLabel(recommendation).toLowerCase()} (“${m.title}”)`, body: why, href: "/admin/reports" });
      activity.record(actor.id, `Recommended to ${opinionLabel(recommendation).toLowerCase()} for reported content “${m.title}”`);
    },
    async allow(actor, id, reason) {
      requireAdmin(actor);
      const why = needReason(reason);
      await wait();
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, lastAction: "allowed", lastActionReason: why, lastActionAt: now(), ...UNFORWARD });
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
      setCase(id, { pending: 0, warned: (cases()[id]?.warned ?? 0) + 1, lastAction: "warned", lastActionReason: why, lastActionAt: now(), ...UNFORWARD });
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
      if (item.submission) patchSubmission(id, { status: "Removed", previousStatus: "Published", removedAt: now(), removedBy: actor.id, removalReason: why, deletesAt: appealWindowsAfter(now()) });
      writeKey(REPORTS_KEY, reports().map((r) => (r.contentId === id && !r.reviewedAt ? { ...r, reviewedAt: now() } : r)));
      setCase(id, { pending: 0, removed: !item.submission, lastAction: "removed", lastActionReason: why, lastActionAt: now(), ...UNFORWARD });
      const owner = users().find((u) => u.tutorId && u.tutorId === item.tutorId);
      if (owner) notify(owner.id, { category: "content", title: `“${item.title}” was removed after reports`, body: `${why} You can appeal from Content within 30 days. After that it is deleted for good.`, href: "/studio/content" });
      activity.record(actor.id, `Removed reported content “${item.title}”: ${why}`);
    },

    /* Appeals */
    appealState(submission, list) {
      const byAdmin = submission?.status === "Removed" && submission.removedBy && userById(submission.removedBy)?.roles?.includes("admin") && userById(submission.removedBy)?.tutorId !== submission.tutorId;
      if (!byAdmin) return { canAppeal: false, why: "Only content an administrator removed can be appealed.", nextAppealAt: null };
      return moderation.nextAppeal(submission.removedAt, list);
    },
    /** The rule for any removal: the first appeal within 30 days, a second 30 days after a rejection, never more than two. */
    nextAppeal(removedAt, list) {
      const forThis = list.filter((a) => a.removedAt === removedAt);
      if (forThis.some((a) => a.status === "Pending")) return { canAppeal: false, why: "Your appeal is waiting for a decision.", nextAppealAt: null };
      if (forThis.length >= 2) return { canAppeal: false, why: "You have used both appeals for this removal.", nextAppealAt: null };
      const t = Date.now();
      if (!forThis.length) {
        const closes = new Date(removedAt).getTime() + APPEAL_WINDOW_DAYS * DAY;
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
      patchSubmission(contentId, { deletesAt: null }); // kept while the appeal waits
      notify(adminIds(), { category: "content", title: `Appeal ${number} of 2: “${sub.title}”`, body: text, href: "/admin/appeals" });
      return made;
    },
    appealWaits: (contentId) => readKey(APPEALS_KEY, EMPTY).some((a) => a.contentId === contentId && a.status === "Pending"),
    async appeals(actor) {
      requireAdmin(actor);
      const ofAccounts = readKey(ACCOUNT_APPEALS_KEY, EMPTY).map((a) => ({ ...a, contentCount: accounts.takenDown(a.userId).length, suspendedBefore: Boolean(suspensions()[a.userId]?.suspendedBefore) }));
      return [...ofAccounts, ...readKey(APPEALS_KEY, EMPTY)].filter((a) => a.status === "Pending").toSorted((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async decideAppeal(actor, id, { decision, reason, kind }) {
      requireAdmin(actor);
      const why = needReason(reason);
      await wait();
      if (kind === "account") return accounts.decide(actor, id, decision === "Restore", why);
      const all = readKey(APPEALS_KEY, EMPTY);
      const found = all.find((a) => a.id === id);
      if (!found || found.status !== "Pending") fail("INVALID_STATE", "This appeal was already decided.");
      const restored = decision === "Restore";
      writeKey(APPEALS_KEY, all.map((a) => (a.id === id ? { ...a, status: restored ? "Restored" : "Rejected", decisionReason: why, decidedAt: now() } : a)));
      const sub = review.getSubmission(found.contentId);
      if (restored && sub?.status === "Removed") patchSubmission(sub.id, { status: sub.previousStatus === "Published" ? "Published" : "Rejected", removedAt: null, removedBy: null, removalReason: null });
      if (!restored && sub) patchSubmission(sub.id, { deletesAt: appealWindowsAfter(now(), found.number < 2 ? 2 : 1) });
      const owner = users().find((u) => u.tutorId && u.tutorId === sub?.tutorId);
      if (owner) notify(owner.id, { category: "content", title: restored ? `Your appeal was accepted: “${found.title}” is back` : `Your appeal for “${found.title}” was rejected`, body: why, href: "/studio/content" });
      activity.record(actor.id, `${restored ? "Accepted" : "Rejected"} the appeal for “${found.title}”: ${why}`);
    },
  };

  /* ---------- Removed Tutor accounts (mirrors backend/api lib/accounts.js; owner's request, 2026-12-28) ---------- */
  const accounts = {
    takenDown: (userId) => review.listSubmissions().filter((s) => s.status === "Removed" && s.removedWithAccount === userId),
    removalOf(userId) {
      const held = suspensions()[userId];
      const items = readKey(ACCOUNT_APPEALS_KEY, EMPTY).filter((a) => a.userId === userId && a.removedAt === held.accountRemovedAt);
      return { reason: held.suspendReason, removedAt: held.accountRemovedAt, ...moderation.nextAppeal(held.accountRemovedAt, items), items };
    },
    async remove(actor, userId, reason) {
      requireAdmin(actor);
      const why = needReason(reason, "reason", 5);
      await wait();
      const user = userById(userId);
      if (!user) fail("NOT_FOUND", "This account no longer exists.");
      if (!user.roles.includes("tutor") || user.roles.includes("admin")) fail("INVALID_STATE", "Only a Tutor's account can be removed. Suspend other accounts instead.");
      if (suspensions()[userId]?.accountRemovedAt) fail("CONFLICT", "This account is already removed.");
      const at = now();
      for (const s of review.listSubmissions().filter((x) => x.tutorId === user.tutorId && UP.includes(x.status))) {
        const inReview = s.status === "WithChecker" ? { checkerId: null, assignedAt: null, reviewedLessons: [] } : {};
        patchSubmission(s.id, { ...inReview, status: "Removed", previousStatus: s.status === "WithChecker" ? "Submitted" : s.status, removedAt: at, removedBy: actor.id, removalReason: why, removedWithAccount: userId });
      }
      const before = suspensions()[userId] ?? null; // a suspension already in force returns with the account
      writeKey(SUSPENSIONS_KEY, { ...suspensions(), [userId]: { suspendedAt: at, suspendReason: why, accountRemovedAt: at, suspendedBefore: before } });
      activity.record(actor.id, `Removed the account of ${user.name}: ${why}`);
    },
    restore(userId) {
      for (const s of accounts.takenDown(userId)) patchSubmission(s.id, { status: s.previousStatus, previousStatus: null, removedAt: null, removedBy: null, removalReason: null, removedWithAccount: null });
      const { [userId]: held, ...rest } = suspensions();
      writeKey(SUSPENSIONS_KEY, held?.suspendedBefore ? { ...rest, [userId]: held.suspendedBefore } : rest);
      writeKey(ACCOUNT_APPEALS_KEY, readKey(ACCOUNT_APPEALS_KEY, EMPTY).map((a) => (a.userId === userId && a.status === "Pending" ? { ...a, status: "Restored", decisionReason: "The administrator reopened the account.", decidedAt: now() } : a)));
    },
    /** In the demo the token is the account id; the real server gives a random one that works once. */
    async appealRemoval({ token, message }) {
      await wait();
      const text = needReason(message, "message", 20);
      const user = userById(token);
      if (!user || !suspensions()[token]?.accountRemovedAt) fail("CONFLICT", "Your account is open again. Sign in to continue.");
      const state = accounts.removalOf(token);
      if (!state.canAppeal) fail("CANNOT_APPEAL", state.why);
      const number = state.items.length + 1;
      writeKey(ACCOUNT_APPEALS_KEY, [...readKey(ACCOUNT_APPEALS_KEY, EMPTY), { id: newId("aa"), kind: "account", userId: token, title: user.name, tutorName: user.name, email: user.email, number, message: text, status: "Pending", createdAt: now(), removedAt: state.removedAt, removalReason: state.reason, decisionReason: null, decidedAt: null }]);
      notify(adminIds(), { category: "account", title: `Account appeal ${number} of 2: ${user.name}`, body: text, href: "/admin/appeals" });
      return accounts.removalOf(token);
    },
    decide(actor, id, restored, why) {
      const all = readKey(ACCOUNT_APPEALS_KEY, EMPTY);
      const found = all.find((a) => a.id === id);
      if (!found || found.status !== "Pending") fail("INVALID_STATE", "This appeal was already decided.");
      writeKey(ACCOUNT_APPEALS_KEY, all.map((a) => (a.id === id ? { ...a, status: restored ? "Restored" : "Rejected", decisionReason: why, decidedAt: now() } : a)));
      if (restored) accounts.restore(found.userId);
      notify(found.userId, { category: "account", title: restored ? "Your appeal was accepted: your account and content are back" : "Your appeal for your account was rejected", body: why, href: "/login" });
      activity.record(actor.id, `${restored ? "Accepted" : "Rejected"} the account appeal of ${found.title}: ${why}`);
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
    /** An Admin deletes a comment; the rating stays and the learner is told. */
    async deleteComment(actor, courseId, reviewId, reason) {
      requireAdmin(actor);
      const why = typeof reason === "string" ? reason.trim() : "";
      if (why.length < 5) fail("VALIDATION_ERROR", "Fix the highlighted fields.", { reason: "Give a reason of at least 5 characters." });
      await wait();
      const all = ratings();
      const row = all[courseId]?.[reviewId];
      if (!row?.comment) fail("NOT_FOUND", "This comment was already deleted.");
      writeKey(RATINGS_KEY, { ...all, [courseId]: { ...all[courseId], [reviewId]: { ...row, comment: "", commentRemoved: true } } });
      const title = catalog.getCourse(courseId)?.title ?? "a course";
      notify(reviewId, { category: "course", title: `An administrator removed your comment on “${title}”`, body: `${why} Your rating still counts.`, href: `/courses/${courseId}` });
      activity.record(actor.id, `Deleted a review comment on “${title}”: ${why}`);
    },
  };

  return { team, staffExtras, moderation, courseReviews, accounts };
}
