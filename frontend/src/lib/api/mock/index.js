import { changesBetween, isMinorEdit, lockedVideoError } from "@/lib/changes";
import { categories, courses, tutors } from "@/mocks/data/catalog";
import { demoUsers } from "@/mocks/data/users";
import { contentCheckers, submissions } from "@/mocks/data/review";
import { readKey, subscribe, writeKey } from "@/lib/storage/localStore";
import { resetPolicy, savePolicy } from "@/lib/monetization";
import { SAMPLE_CUES, SUBTITLE_LANGUAGES } from "@/mocks/data/subtitles";
import { ApiError } from "../errors";
import { GRANTS_KEY, createAccountApi } from "./account";
import { createStaffApi } from "./staff";
import { appealWindowsAfter, createGovernanceApi } from "./governance";
import { isManagedStaff, lessonKeysOf } from "@/lib/governance";
import { createFinanceApi, suspensions } from "./finance";
import { createEngageApi } from "./engage";
import { passwordIssues, validateDecision, validateReview, validateSubmission, validateTutorApplication, validateVideoFile } from "@/lib/validation";
import { TUTOR_CRITERIA_IDS } from "@/lib/tutorCriteria";
import { correctedTerms, relevance, searchEntry, searchTerms } from "@/lib/search";

/** Mock adapter: fixtures plus localStorage. Mirrors the shape of the HTTP adapter. */

const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
const USERS_KEY = "tutorial-com:mock-users";
const REVIEW_KEY = "tutorial-com:mock-review";
const CREATED_KEY = "tutorial-com:mock-created";
const learningKey = (userId) => `tutorial-com:learning:${userId}`;
const EMPTY_LEARNING = Object.freeze({ enrollments: {}, payments: [] });
const EMPTY_LIST = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});
const EMPTY_SUBMISSION = { checkerId: null, recommendation: null, checkerComments: null, reviewedAt: null, adminNote: null, decidedAt: null, assignedAt: null, urgent: false, reviewedLessons: [] };

/* ───────────── Catalog (M8, M5-FE-1) ───────────── */

const SORTS = {
  relevance: (a, b) => b.trendingScore - a.trendingScore,
  "most-viewed": (a, b) => b.views - a.views,
  newest: (a, b) => String(b.publishedAt ?? b.updatedAt ?? "").localeCompare(String(a.publishedAt ?? a.updatedAt ?? "")),
  rating: (a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || b.views - a.views,
};
const DAY_MS = 24 * 60 * 60 * 1000;
const UPLOADED = { hour: DAY_MS / 24, today: DAY_MS, week: 7 * DAY_MS, month: 30 * DAY_MS, year: 365 * DAY_MS };
const DURATIONS = { short: [0, 240], medium: [240, 1200], long: [1200, Infinity] };

/** What the search looks at in a course or video (lib/search.js, the same rules as the API). */
const entryOf = (c) =>
  searchEntry({
    title: c.title,
    tutor: (tutors.find((t) => t.id === c.tutorId) ?? userTutor(c.tutorId))?.name ?? c.tutorName,
    language: categories.find((x) => x.id === c.categoryId)?.name,
    tags: [c.level, c.priceMinor > 0 ? "paid" : "free"],
    lessons: (c.sections ?? []).flatMap((s) => [s.title, ...(s.lessons ?? []).map((l) => l.title)]),
    description: [c.subtitle, c.description, ...(c.outcomes ?? [])].filter(Boolean).join("\n"),
  });

const MOCK_CATALOG = Object.freeze({ ready: true, error: null });

export const catalog = {
  // The fixture catalog is static: the subscription API exists so screens read both adapters the same way.
  subscribe: () => () => {},
  getSnapshot: () => MOCK_CATALOG,
  getServerSnapshot: () => MOCK_CATALOG,
  isAsync: false,
  load: async () => {},
  ensureCourse: async () => {},
  courseState: (id) => (courses.some((c) => c.id === id) ? "ready" : "missing"),
  getVideo: () => null,
  count: () => courses.length,
  listCategories: () => categories,
  getCategory: (id) => categories.find((c) => c.id === id) ?? null,
  getTutor: (id) => tutors.find((t) => t.id === id) ?? userTutor(id),
  getCourse: (id) => courses.find((c) => c.id === id) ?? null,
  listCourseIds: () => courses.map((c) => c.id),
  /** Search and filter (M8-FE-1, M8-FE-4, M8-FE-6), the best match first. `terms` are given when the spelling was corrected. */
  listCourses({ q = "", category = "", price = "", level = "", sort = "relevance", uploaded = "", duration = "" } = {}, { items = courses, terms = searchTerms(q) } = {}) {
    const [minSec, maxSec] = DURATIONS[duration] ?? [0, Infinity];
    const since = UPLOADED[uploaded] ? Date.now() - UPLOADED[uploaded] : 0;
    const order = SORTS[sort] ?? SORTS.relevance;
    return items
      .filter((c) => !since || Date.parse(c.publishedAt ?? c.updatedAt) >= since)
      .filter((c) => (c.durationSec ?? 0) >= minSec && (c.durationSec ?? 0) < maxSec)
      .filter((c) => !category || c.categoryId === category)
      .filter((c) => !level || c.level === level)
      .filter((c) => (price === "free" ? c.priceMinor === 0 : price === "paid" ? c.priceMinor > 0 : true))
      .map((c) => ({ c, score: terms.length ? relevance(q, terms, entryOf(c)) : 1 }))
      .filter((r) => r.score > 0)
      .toSorted((a, b) => (sort === "relevance" ? b.score - a.score : 0) || order(a.c, b.c))
      .map((r) => r.c);
  },
  /** Courses and the demo's published videos for one search, with the spelling corrected when nothing matches. */
  searchFixtures(filters, videos = EMPTY_LIST) {
    const run = (q, terms) => ({ courses: catalog.listCourses({ ...filters, q }, { terms }), videos: catalog.listCourses({ ...filters, q, price: "", level: "" }, { items: videos, terms }) });
    const found = run(filters.q, searchTerms(filters.q));
    if (found.courses.length || found.videos.length) return { ...found, correctedTo: null };
    const terms = correctedTerms(filters.q, [...courses, ...videos].map(entryOf));
    return terms ? { ...run(terms.join(" "), terms), correctedTo: terms.join(" ") } : { ...found, correctedTo: null };
  },
  /** Trending (M8-FE-3): by trending score. */
  listTrending: (limit = 4) => courses.toSorted(SORTS.relevance).slice(0, limit),
  /** Recommendations (M8-FE-2): newest first; personalised once the API exists. */
  listRecommended: (limit = 4) => courses.toSorted(SORTS.newest).slice(0, limit),
  /** Related courses (M8-FE-5): same category first, then same level. */
  listRelated(courseId, limit = 4) {
    const course = courses.find((c) => c.id === courseId);
    if (!course) return [];
    return courses
      .filter((c) => c.id !== courseId)
      .toSorted((a, b) => Number(b.categoryId === course.categoryId) - Number(a.categoryId === course.categoryId) || Number(b.level === course.level) - Number(a.level === course.level))
      .slice(0, limit);
  },
  listByTutor: (tutorId) => courses.filter((c) => c.tutorId === tutorId),
  listTutorIds: () => tutors.map((t) => t.id),
  /** Tutor search (G11, M8-FE-1): tutors with published content, by name or headline, then by what they teach (`match`). */
  async searchTutors(q = "") {
    const all = [...courses, ...publishedVideos()];
    const run = (query, terms) =>
      tutors.flatMap((t) => {
        const own = all.filter((c) => c.tutorId === t.id);
        const tutor = `${t.name} ${t.headline}`;
        if (!own.length) return [];
        if (relevance(query, terms, searchEntry({ tutor }))) return [{ ...t, ...tutorTotals(t.id), match: "name" }];
        return own.some((c) => relevance(query, terms, searchEntry({ tutor, language: entryOf(c).language }))) ? [{ ...t, ...tutorTotals(t.id), match: "language" }] : [];
      });
    let found = run(q, searchTerms(q));
    const terms = found.length ? null : correctedTerms(q, all.map(entryOf));
    if (terms) found = run(terms.join(" "), terms);
    return found.toSorted((a, b) => Number(b.match === "name") - Number(a.match === "name") || b.views - a.views);
  },
  /** A Tutor's public profile (G11), or null when there is no such Tutor. */
  async getTutorProfile(tutorId) {
    const tutor = catalog.getTutor(tutorId);
    if (!tutor) return null;
    const totals = tutorTotals(tutorId);
    return { ...tutor, ...totals, publishedCount: totals.videoCount + totals.courseCount };
  },
  async listTutorContent(tutorId) {
    return { courses: catalog.listByTutor(tutorId), videos: publishedVideos().filter((v) => v.tutorId === tutorId) };
  },
  /** Search-box suggestions (M8-FE-1): Tutors, titles and languages first; lessons and a corrected spelling only when those find nothing. */
  async suggest(q = "") {
    if (!q.trim()) return EMPTY_LIST;
    const rows = [...courses.map((c) => ({ kind: "course", c })), ...publishedVideos().map((c) => ({ kind: "video", c }))].map((r) => ({ ...r, entry: entryOf(r.c) }));
    const run = (query, terms, options) => {
      // Tutors first, then their content and any title that matches (owner's request, 2026-12-14), each with who made it.
      const people = tutors.filter((t) => relevance(query, terms, searchEntry({ tutor: t.name }))).slice(0, 3);
      const content = rows
        .map((r) => ({ ...r, score: relevance(query, terms, r.entry, options) }))
        .filter((r) => r.score > 0)
        .toSorted((a, b) => b.score - a.score || (b.c.views ?? 0) - (a.c.views ?? 0))
        .slice(0, 8 - people.length);
      return [
        ...people.map((t) => ({ kind: "tutor", id: t.id, title: t.name, subtitle: t.headline || "Tutor" })),
        ...content.map(({ kind, c }) => ({ kind, id: c.id, title: c.title, subtitle: catalog.getTutor(c.tutorId)?.name ?? "" })),
      ];
    };
    let items = run(q, searchTerms(q), { withBody: false });
    if (!items.length) items = run(q, searchTerms(q));
    const terms = items.length ? null : correctedTerms(q, rows.map((r) => r.entry));
    return terms ? run(terms.join(" "), terms) : items;
  },
};

/** Published standalone videos in this browser's review workflow (the demo has no server-side video list). */
const publishedVideos = () => review.listSubmissions().filter((s) => s.type === "Video" && s.status === "Published");
function tutorTotals(tutorId) {
  const own = courses.filter((c) => c.tutorId === tutorId);
  const videos = publishedVideos().filter((v) => v.tutorId === tutorId);
  return {
    courseCount: own.length,
    videoCount: videos.length,
    views: own.reduce((n, c) => n + (c.views ?? 0), 0) + videos.reduce((n, v) => n + (v.views ?? 0), 0),
    students: own.reduce((n, c) => n + (c.enrolledCount ?? 0), 0),
  };
}

/* ───────────── Authentication (M1, demo only) ───────────── */

const TOKENS_KEY = "tutorial-com:mock-tokens";
const OUTBOX_KEY = "tutorial-com:dev-outbox";
const APPS_KEY = "tutorial-com:mock-tutor-apps";
const CODE_TTL_MS = 15 * 60 * 1000; // verification code: 15 minutes
const RESET_TTL_MS = 30 * 60 * 1000; // reset link: 30 minutes
const MAX_CODE_ATTEMPTS = 5;

/** Base users plus role grants (Tutor approval, D4). Stable reference until something changes. */
let usersCache = { users: null, grants: null, list: demoUsers };
function allUsers() {
  const users = readKey(USERS_KEY, EMPTY_LIST);
  const grants = readKey(GRANTS_KEY, EMPTY_OBJECT);
  if (users !== usersCache.users || grants !== usersCache.grants) {
    const list = [...demoUsers, ...users].map((u) => (grants[u.id] ? { ...u, ...grants[u.id] } : u));
    usersCache = { users, grants, list };
  }
  return usersCache.list;
}
const findByEmail = (email) => allUsers().find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
function userTutor(tutorId) {
  const user = allUsers().find((u) => u.tutorId === tutorId);
  return user ? { id: tutorId, name: user.name, headline: "Tutor", bio: "" } : null;
}

const account = createAccountApi({
  findUser: (id) => allUsers().find((u) => u.id === id) ?? null,
  categoryIds: () => categories.map((c) => c.id),
  enrolledCount: (userId) => Object.keys(readLearning(userId).enrollments).length,
});
export const { profiles, settings, notifications, activity } = account;
const adminIds = () => allUsers().filter((u) => u.roles.includes("admin")).map((u) => u.id);
const tutorUserId = (tutorId) => allUsers().find((u) => u.tutorId === tutorId)?.id;
const notify = (userIds, n) => [].concat(userIds).forEach((id) => account.notifications.push(id, n));

/* Tokens are stored as SHA-256 hashes, are single use and expire. */
async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
function randomCode() {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return String(n % 1000000).padStart(6, "0");
}

async function issueToken(type, userId, secret, ttlMs) {
  const now = Date.now();
  const tokens = readKey(TOKENS_KEY, EMPTY_LIST).map((t) => (t.type === type && t.userId === userId && !t.usedAt ? { ...t, usedAt: now } : t));
  writeKey(TOKENS_KEY, [...tokens, { id: `tok-${now}-${randomHex(3)}`, type, userId, hash: await sha256(`${type}:${secret}`), expiresAt: now + ttlMs, usedAt: null, attempts: 0 }]);
}

/** Development stand-in for email delivery. Nothing is sent; messages are shown on screen (D12 later). */
function deliverDev(to, kind, payload) {
  writeKey(OUTBOX_KEY, [{ id: `mail-${Date.now()}-${randomHex(2)}`, to: to.toLowerCase(), kind, createdAt: new Date().toISOString(), ...payload }, ...readKey(OUTBOX_KEY, EMPTY_LIST)].slice(0, 20));
}

function tokenError(token, now) {
  if (!token || token.usedAt) return new ApiError("TOKEN_INVALID", "This code or link is invalid or has already been used.");
  if (token.expiresAt <= now) return new ApiError("TOKEN_EXPIRED", "This code or link has expired. Request a new one.");
  return null;
}

async function issueVerificationCode(user) {
  const code = randomCode();
  await issueToken("verify", user.id, code, CODE_TTL_MS);
  deliverDev(user.email, "verify", { code });
}

export const auth = {
  /** The demo has no server and no Google connection: "Continue with Google" signs in as the demo Student instead. */
  googleConfig: async () => ({ enabled: true, demo: true }),
  signInWithGoogle: async () => {
    throw new ApiError("GOOGLE_UNAVAILABLE", "Sign-in with Google needs the real server.");
  },
  async googleDemoSignIn() {
    await wait();
    const user = demoUsers.find((u) => u.roles.every((role) => role === "student"));
    if (!user) throw new ApiError("GOOGLE_UNAVAILABLE", "The demo Student account is not available.");
    account.activity.record(user.id, "Signed in with Google (demo)");
    return user;
  },
  signsInOnVerify: true, // the mock verifies and signs in at once; the real API asks for the password once
  listDemoUsers: () => demoUsers,
  usersKey: USERS_KEY,
  grantsKey: GRANTS_KEY,
  outboxKey: OUTBOX_KEY,
  findUser: (userId) => allUsers().find((u) => u.id === userId) ?? null,
  /** Dev mailbox for an address (newest first). Real delivery is not configured. */
  listDevMessages: (email) => readKey(OUTBOX_KEY, EMPTY_LIST).filter((m) => m.to === String(email).trim().toLowerCase()),
  async login({ email }) {
    await wait();
    const user = findByEmail(email);
    // Generic message so the response does not reveal which accounts exist (M1-FE-2).
    if (!user) throw new ApiError("INVALID_CREDENTIALS", "Invalid email or password.");
    if (user.emailVerified === false) throw new ApiError("EMAIL_NOT_VERIFIED", "Verify your email address before signing in.", { email: user.email });
    if (suspensions()[user.id]?.accountRemovedAt) throw new ApiError("ACCOUNT_REMOVED", "Your account was removed by an administrator.", { token: user.id, ...governance.accounts.removalOf(user.id) });
    if (suspensions()[user.id]) throw new ApiError("ACCOUNT_SUSPENDED", "This account is suspended. Contact the administrator if you think this is a mistake.");
    account.activity.record(user.id, "Signed in");
    return user;
  },
  appealRemoval: (body) => governance.accounts.appealRemoval(body),
  async signup({ name, email }) {
    await wait();
    if (findByEmail(email)) throw new ApiError("EMAIL_TAKEN", "An account with this email already exists.");
    const normalised = email.trim().toLowerCase();
    // New accounts are unverified Students; the Tutor role is granted separately (D4).
    const user = { id: `u-${normalised.replace(/[^a-z0-9]/g, "-")}`, name: name.trim(), email: normalised, roles: ["student"], emailVerified: false };
    writeKey(USERS_KEY, [...readKey(USERS_KEY, EMPTY_LIST), user]);
    await issueVerificationCode(user);
    return user;
  },
  /** Marks the account verified when the code is valid (M1-FE-6). Wrong codes count; too many invalidate it. */
  async verifyEmail(email, code) {
    await wait();
    const user = findByEmail(email);
    const now = Date.now();
    const tokens = readKey(TOKENS_KEY, EMPTY_LIST);
    const token = user && tokens.find((t) => t.type === "verify" && t.userId === user.id && !t.usedAt);
    const problem = tokenError(token, now);
    if (problem) throw problem;
    if ((await sha256(`verify:${String(code).trim()}`)) !== token.hash) {
      const attempts = token.attempts + 1;
      writeKey(TOKENS_KEY, tokens.map((t) => (t.id === token.id ? { ...t, attempts, usedAt: attempts >= MAX_CODE_ATTEMPTS ? now : null } : t)));
      throw new ApiError("TOKEN_INVALID", attempts >= MAX_CODE_ATTEMPTS ? "Too many incorrect attempts. Request a new code." : "That code is incorrect.");
    }
    writeKey(TOKENS_KEY, tokens.map((t) => (t.id === token.id ? { ...t, usedAt: now } : t)));
    writeKey(USERS_KEY, readKey(USERS_KEY, EMPTY_LIST).map((u) => (u.id === user.id ? { ...u, emailVerified: true } : u)));
    account.activity.record(user.id, "Verified email address");
    return auth.findUser(user.id);
  },
  /** Sends a fresh code to an unverified account. The reply never reveals whether the email exists. */
  async resendVerification(email) {
    await wait();
    const user = findByEmail(email);
    if (user && user.emailVerified === false) await issueVerificationCode(user);
  },
  /** Always resolves the same way, so the form cannot be used to discover accounts (M1-FE-3). */
  async requestPasswordReset(email) {
    await wait();
    const user = findByEmail(email);
    if (!user || isManagedStaff(user)) return; // Checker passwords are reset by the administrator
    const secret = randomHex(32);
    await issueToken("reset", user.id, secret, RESET_TTL_MS);
    deliverDev(user.email, "reset", { token: secret });
  },
  /** True when the reset token exists, is unused and has not expired. */
  async checkResetToken(token) {
    await wait(100);
    const hash = await sha256(`reset:${token}`);
    return !tokenError(readKey(TOKENS_KEY, EMPTY_LIST).find((t) => t.type === "reset" && t.hash === hash), Date.now());
  },
  /**
   * Change the password while signed in, confirmed by a 6-digit code "emailed" to the account (shown on screen in the demo).
   * The demo checks no passwords, so the code and the new password's rules are what is checked.
   */
  async requestPasswordCode({ userId, currentPassword }) {
    await wait();
    const user = auth.findUser(userId);
    if (!user) throw new ApiError("UNAUTHENTICATED", "Sign in again to change your password.");
    if (isManagedStaff(user)) throw new ApiError("FORBIDDEN", "Content Checkers can't change their own password. Send a request to the administrator from Account settings.");
    if (!currentPassword) throw new ApiError("VALIDATION_ERROR", "Enter your current password.", { currentPassword: "Enter your current password." });
    const code = randomCode();
    await issueToken("password", user.id, code, CODE_TTL_MS);
    deliverDev(user.email, "password-change", { code });
    return { sentTo: user.email };
  },
  async changePassword({ userId, newPassword, code }) {
    await wait();
    const issues = passwordIssues(newPassword ?? "");
    if (issues.length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", { newPassword: `Password needs ${issues.join(", ")}.` });
    const now = Date.now();
    const tokens = readKey(TOKENS_KEY, EMPTY_LIST);
    const token = tokens.findLast((t) => t.type === "password" && t.userId === userId && !t.usedAt);
    const problem = tokenError(token, now);
    if (problem) throw problem;
    if ((await sha256(`password:${String(code).trim()}`)) !== token.hash) {
      const attempts = token.attempts + 1;
      writeKey(TOKENS_KEY, tokens.map((t) => (t.id === token.id ? { ...t, attempts, usedAt: attempts >= MAX_CODE_ATTEMPTS ? now : null } : t)));
      throw new ApiError("TOKEN_INVALID", attempts >= MAX_CODE_ATTEMPTS ? "Too many incorrect attempts. Request a new code." : "That code is incorrect.");
    }
    writeKey(TOKENS_KEY, tokens.map((t) => (t.id === token.id ? { ...t, usedAt: now } : t)));
    account.activity.record(userId, "Changed password");
  },
  /** The demo sign-in checks no passwords, so only the token is consumed (no password is stored). */
  async resetPassword(token, password) {
    await wait();
    const issues = passwordIssues(password ?? "");
    if (issues.length) throw new ApiError("VALIDATION_ERROR", `Password needs ${issues.join(", ")}.`);
    const hash = await sha256(`reset:${token}`);
    const tokens = readKey(TOKENS_KEY, EMPTY_LIST);
    const found = tokens.find((t) => t.type === "reset" && t.hash === hash);
    const problem = tokenError(found, Date.now());
    if (problem) throw problem;
    writeKey(TOKENS_KEY, tokens.map((t) => (t.userId === found.userId && t.type === "reset" && !t.usedAt ? { ...t, usedAt: Date.now() } : t)));
    account.activity.record(found.userId, "Password reset completed");
  },
  async logout(userId) {
    await wait(100);
    account.activity.record(userId, "Signed out");
  },
};

/* ───────────── Tutor application (D4, UC "Register as Tutor") ───────────── */

export const tutorApplications = {
  key: APPS_KEY,
  listAll: () => readKey(APPS_KEY, EMPTY_LIST),
  /** The user's most recent application, or null. */
  getMine: (userId) => readKey(APPS_KEY, EMPTY_LIST).find((a) => a.userId === userId) ?? null,
  async submit(user, input) {
    await wait();
    if (user.roles.includes("tutor")) throw new ApiError("INVALID_STATE", "You are already a Tutor.");
    const mine = tutorApplications.getMine(user.id);
    if (mine?.status === "Pending") throw new ApiError("INVALID_STATE", "You already have an application waiting for review.");
    const errors = validateTutorApplication(input);
    if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields before submitting.", errors);
    const application = {
      id: `app-${Date.now().toString(36)}`,
      userId: user.id,
      applicantName: user.name,
      email: user.email,
      bio: input.bio.trim(),
      languages: input.languages,
      qualifications: input.qualifications.trim(),
      sampleUrl: input.sampleUrl?.trim() || null,
      status: "Pending",
      submittedAt: new Date().toISOString(),
      decidedAt: null,
      note: null,
    };
    writeKey(APPS_KEY, [application, ...readKey(APPS_KEY, EMPTY_LIST)]);
    account.activity.record(user.id, "Submitted a Tutor application");
    notify(adminIds(), { category: "account", title: `New Tutor application from ${user.name}`, href: "/admin/applications" });
    return application;
  },
  /** Admin deletes an application record (owner's request, 2026-12-28). A Tutor role already granted stays. */
  async remove(applicationId) {
    await wait();
    const apps = readKey(APPS_KEY, EMPTY_LIST);
    if (!apps.some((a) => a.id === applicationId)) throw new ApiError("NOT_FOUND", "The application could not be found.");
    writeKey(APPS_KEY, apps.filter((a) => a.id !== applicationId));
  },
  /** Admin approves (adds the Tutor role beside Student) or rejects with a reason (K05). */
  async decide(applicationId, { decision, note, criteriaMet = [] }) {
    await wait();
    const apps = readKey(APPS_KEY, EMPTY_LIST);
    const app = apps.find((a) => a.id === applicationId);
    if (!app) throw new ApiError("NOT_FOUND", "The application could not be found.");
    if (app.status !== "Pending") throw new ApiError("INVALID_STATE", "This application has already been decided.");
    if (decision !== "Approve" && decision !== "Reject") throw new ApiError("VALIDATION_ERROR", "Choose a decision.");
    const met = [...new Set(criteriaMet)].filter((id) => TUTOR_CRITERIA_IDS.includes(id));
    // The checklist is optional (owner's request, 2026-12-28): any criteria, or none, may be recorded on approval.
    const reason = note?.trim() ?? "";
    if (decision === "Reject" && reason.length < 10) throw new ApiError("VALIDATION_ERROR", "Give the applicant a reason (at least 10 characters).", { note: "Give the applicant a reason (at least 10 characters)." });
    const decidedAt = new Date().toISOString();
    writeKey(APPS_KEY, apps.map((a) => (a.id === applicationId ? { ...a, status: decision === "Approve" ? "Approved" : "Rejected", decidedAt, note: reason || null, criteriaMet: met } : a)));
    if (decision === "Approve") {
      const user = auth.findUser(app.userId);
      const grants = readKey(GRANTS_KEY, EMPTY_OBJECT);
      writeKey(GRANTS_KEY, { ...grants, [app.userId]: { ...grants[app.userId], roles: [...new Set([...user.roles, "tutor"])], tutorId: user.tutorId ?? `t-${app.userId}` } });
    }
    notify(app.userId, {
      category: "account",
      title: decision === "Approve" ? "Your Tutor application was approved" : "Your Tutor application was not approved",
      body: decision === "Approve" ? "You can now switch to Tutor mode." : reason,
      href: "/become-tutor",
    });
    account.activity.record(app.userId, decision === "Approve" ? "Tutor application approved" : "Tutor application rejected");
  },
};

/* ───────────── Learning: enrollment and progress (M5) ───────────── */

function readLearning(userId) {
  return readKey(learningKey(userId), EMPTY_LEARNING);
}

function updateEnrollment(userId, courseId, updater) {
  const state = readLearning(userId);
  const current = state.enrollments[courseId];
  if (!current) throw new ApiError("NOT_ENROLLED", "You are not enrolled in this course.");
  writeKey(learningKey(userId), {
    ...state,
    enrollments: { ...state.enrollments, [courseId]: updater(current) },
  });
}

export const learning = {
  /** Snapshot of a user's enrollments and payments (stable reference until it changes). */
  getMyLearning(userId) {
    return userId ? readLearning(userId) : EMPTY_LEARNING;
  },
  /** Free-course enrollment (M5-FE-1). Paid courses enroll through payments.checkout. */
  async enroll(userId, courseId) {
    await wait();
    const course = catalog.getCourse(courseId);
    if (!course) throw new ApiError("NOT_FOUND", "Course not found.");
    if (course.priceMinor > 0) throw new ApiError("PAYMENT_REQUIRED", "This course requires purchase.");
    enrollInternal(userId, courseId);
  },
  async setLessonComplete(userId, courseId, lessonId, completed) {
    await wait(120);
    updateEnrollment(userId, courseId, (e) => {
      const ids = new Set(e.completedLessonIds);
      if (completed) ids.add(lessonId);
      else ids.delete(lessonId);
      return { ...e, completedLessonIds: [...ids], lastLessonId: lessonId };
    });
  },
  async setLastLesson(userId, courseId, lessonId) {
    updateEnrollment(userId, courseId, (e) => ({ ...e, lastLessonId: lessonId }));
  },
};

function enrollInternal(userId, courseId) {
  const state = readLearning(userId);
  if (state.enrollments[courseId]) return;
  writeKey(learningKey(userId), {
    ...state,
    enrollments: {
      ...state.enrollments,
      [courseId]: { courseId, enrolledAt: new Date().toISOString(), completedLessonIds: [], lastLessonId: null },
    },
  });
  const title = catalog.getCourse(courseId)?.title ?? "a course";
  notify(userId, { category: "course", title: `You're enrolled in ${title}`, href: `/courses/${courseId}` });
  account.activity.record(userId, `Enrolled in ${title}`);
}

/* ───────────── Payments (M10-FE-1, sandbox only) ───────────── */

export const checkoutApi = {
  /**
   * Simulated card payment. Only the last 4 digits are kept. A card number
   * ending in 0002 simulates a declined payment (payment-failure state).
   */
  async checkout({ userId, courseId, cardNumber }) {
    await wait(700);
    const course = catalog.getCourse(courseId);
    if (!course) throw new ApiError("NOT_FOUND", "Course not found.");
    const digits = cardNumber.replace(/\D/g, "");
    const payment = {
      id: `pay-${Date.now()}`,
      courseId,
      amountMinor: course.priceMinor,
      currency: course.currency,
      last4: digits.slice(-4),
      createdAt: new Date().toISOString(),
      status: digits.endsWith("0002") ? "Failed" : "Success",
    };
    const state = readLearning(userId);
    writeKey(learningKey(userId), { ...state, payments: [...state.payments, payment] });
    if (payment.status === "Failed") {
      throw new ApiError("PAYMENT_DECLINED", "Your card was declined. No money was taken.", { payment });
    }
    enrollInternal(userId, courseId);
    return payment;
  },
};

/* ───────────── Content review (M3-FE-2 to M3-FE-5) ───────────── */

let merged = { overrides: null, created: null, list: submissions };

/** Mock upload adapter. It records file METADATA only; no bytes are stored (video storage is TBD-04). */
export const uploads = {
  mock: true,
  /** Automatic captions come from the server (M7-FE-1). The demo player already has sample subtitles in every language. */
  async autoCaptions() {
    return null;
  },
  async upload(file) {
    await wait(400);
    const errors = validateVideoFile(file);
    if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", errors.file, errors);
    return { uploadId: `mock-${Date.now().toString(36)}`, name: file.name, sizeBytes: file.size, mimeType: file.type, storage: "mock" };
  },
  /** The demo keeps a small copy of the thumbnail in this browser (as a data URL), since it has no file storage. */
  async uploadThumbnail(blob) {
    const { blobToDataUrl, imageToJpeg } = await import("@/lib/image");
    const url = await blobToDataUrl(await imageToJpeg(blob, 480));
    return { uploadId: `mock-thumb-${Date.now().toString(36)}`, url };
  },
  thumbnailSrc: (item) => item?.thumbnail?.url ?? null,
};

export const review = {
  listCheckers: () => contentCheckers,
  /** Fixtures + tutor-created submissions + local changes; stable reference until something changes. */
  listSubmissions() {
    const overrides = readKey(REVIEW_KEY, EMPTY_OBJECT);
    const created = readKey(CREATED_KEY, EMPTY_LIST);
    if (overrides !== merged.overrides || created !== merged.created) {
      const all = [...created, ...submissions];
      merged = { overrides, created, list: all.map((s) => (overrides[s.id] ? { ...s, ...overrides[s.id] } : s)).filter((s) => !s.deletedForever) };
    }
    return merged.list;
  },
  /**
   * Tutor saves a draft or submits for review (M3-FE-1, M3-FE-9, M3-FE-10). A draft may be
   * incomplete; submitting needs complete, valid metadata. Submitted content enters the
   * admin queue with status "Submitted".
   */
  async saveSubmission(tutorId, input, { submit = false } = {}) {
    await wait();
    const existing = input.id ? review.getSubmission(input.id) : null;
    // Drafts and returned (Rejected) content can be edited. Published content is edited through a revision
    // (review.revise), which goes back to review while the live version stays up (M3-FE-8).
    if (existing && (existing.tutorId !== tutorId || !["Draft", "Rejected"].includes(existing.status))) {
      throw new ApiError("FORBIDDEN", "Only your own drafts and returned content can be edited.");
    }
    if (!input.title?.trim()) throw new ApiError("VALIDATION_ERROR", "Give the content a title before saving.", { title: "Enter a title." });
    if (submit) {
      const errors = validateSubmission(input);
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields before submitting.", errors);
    }
    // An edit of published content (M3-FE-8): the video stays, and the list of changes goes to the reviewers (owner's decisions, 2026-12-15).
    const original = existing?.revisionOf ? review.getSubmission(existing.revisionOf) : null;
    if (existing?.revisionOf && original?.status !== "Published") throw new ApiError("INVALID_STATE", "The published version of this content was removed, so these changes can no longer be applied.");
    const locked = lockedVideoError(original, input);
    if (locked) throw new ApiError("VALIDATION_ERROR", locked, { [input.type === "Video" ? "file" : "sections"]: locked });
    const changes = original ? changesBetween(original, input) : [];
    if (original && submit && !changes.length) throw new ApiError("VALIDATION_ERROR", "Nothing has changed yet. Make a change before submitting.");
    const minorEdit = Boolean(original && isMinorEdit(changes));
    const record = {
      ...existing,
      ...input,
      ...EMPTY_SUBMISSION, // a revised item starts a fresh review: earlier recommendation and feedback are cleared
      changes,
      minorEdit,
      id: existing?.id ?? `sub-${Date.now().toString(36)}`,
      tutorId,
      title: input.title.trim(),
      status: submit ? (minorEdit ? "AwaitingAdmin" : "Submitted") : "Draft", // a minor edit needs no Checker
      submittedAt: submit ? new Date().toISOString() : null,
      durationSec: input.type === "Course" ? 0 : (input.file ? 600 : 0),
    };
    const created = readKey(CREATED_KEY, EMPTY_LIST);
    // Earlier workflow changes (checker, decision) are stored as overrides; a revision replaces them.
    const { [record.id]: _replaced, ...remaining } = readKey(REVIEW_KEY, EMPTY_OBJECT);
    if (_replaced) writeKey(REVIEW_KEY, remaining);
    writeKey(CREATED_KEY, [record, ...created.filter((s) => s.id !== record.id)]);
    if (submit) {
      notify(tutorUserId(tutorId), { category: "content", title: `“${record.title}” was submitted for review`, body: "You will be told as soon as there is a decision.", href: "/studio/content" });
      notify(adminIds(), { category: "content", title: minorEdit ? `Minor edit waiting for your decision: ${record.title}` : original ? `Edit awaiting forwarding: ${record.title}` : `New submission awaiting forwarding: ${record.title}`, href: "/admin/approvals" });
    }
    return record;
  },
  /** The Tutor withdraws an edit still under review back to a Draft (owner's request, 2026-12-15); the live version is untouched. */
  async withdraw(tutorId, submissionId) {
    await wait();
    const current = requireSubmission(submissionId);
    if (current.tutorId !== tutorId) throw new ApiError("FORBIDDEN", "You can only withdraw your own changes.");
    if (!current.revisionOf || !["Submitted", "WithChecker", "AwaitingAdmin"].includes(current.status)) throw new ApiError("INVALID_STATE", "Only changes to published content that are still under review can be withdrawn.");
    if (current.recommendation) throw new ApiError("INVALID_STATE", "A Content Checker has already reviewed these changes. Wait for the administrator's decision.");
    patchSubmission(submissionId, { ...EMPTY_SUBMISSION, status: "Draft", submittedAt: null, directDecision: false });
    if (current.status === "WithChecker" && current.checkerId) notify(current.checkerId, { category: "content", title: `Review no longer needed: ${current.title}`, body: "The Tutor withdrew these changes.", href: "/checker/queue" });
    return review.getSubmission(submissionId);
  },
  /**
   * Remove content (M3-FE-6). A Tutor removes their own content that is a draft, returned or published; content
   * under review cannot be removed by the Tutor. An Administrator may remove any content and must give a reason.
   * Removed content leaves public access and the removal is recorded.
   */
  async remove(actor, submissionId, { reason } = {}) {
    await wait();
    const found = review.getSubmission(submissionId);
    if (!found || found.status === "Removed") throw new ApiError("NOT_FOUND", "The content could not be found.");
    const isAdmin = actor?.roles?.includes("admin");
    const isOwner = actor?.roles?.includes("tutor") && actor.tutorId === found.tutorId;
    if (!isAdmin && !isOwner) throw new ApiError("FORBIDDEN", "You can only remove your own content.");
    if (!isAdmin && !["Draft", "Rejected", "Published"].includes(found.status)) {
      throw new ApiError("INVALID_STATE", "Content under review cannot be removed. Wait for the decision first.");
    }
    const text = typeof reason === "string" ? reason.trim() : "";
    if (isAdmin && text.length < 10) throw new ApiError("VALIDATION_ERROR", "Record a reason for the removal (at least 10 characters).", { reason: "Record a reason (at least 10 characters)." });
    const removedAt = new Date().toISOString();
    patchSubmission(submissionId, { status: "Removed", previousStatus: found.status, removedAt, removedBy: actor.id, removalReason: text || null, deletesAt: isAdmin ? appealWindowsAfter(removedAt) : null });
    if (isAdmin) notify(tutorUserId(found.tutorId), { category: "content", title: `“${found.title}” was removed by an administrator`, body: text, href: "/studio/content" });
    account.activity.record(actor.id, `Removed content “${found.title}”`);
  },
  /** An Admin deletes removed content for good (owner's request, 2026-12-28). The server also does it by itself on `deletesAt`; the demo only shows the date. */
  async deleteForever(actor, submissionId) {
    await wait();
    if (!actor?.roles?.includes("admin")) throw new ApiError("FORBIDDEN", "Only administrators can do this.");
    const found = requireSubmission(submissionId);
    if (found.status !== "Removed") throw new ApiError("INVALID_STATE", "This content is still in use. Remove it first, then you can delete it for good.");
    if (governance.moderation.appealWaits(submissionId)) throw new ApiError("INVALID_STATE", "The Tutor's appeal is waiting for a decision. Answer it on the Appeals page first.");
    patchSubmission(submissionId, { deletedForever: true });
    if (found.removedBy !== tutorUserId(found.tutorId)) notify(tutorUserId(found.tutorId), { category: "content", title: `“${found.title}” was deleted for good`, body: "An administrator deleted it. It can't be brought back.", href: "/studio/content" });
    account.activity.record(actor.id, `Deleted “${found.title}” for good`);
  },
  /** Tutor deletes their own draft (M3-FE-6). */
  async deleteDraft(tutorId, submissionId) {
    await wait();
    const found = review.getSubmission(submissionId);
    if (!found || found.tutorId !== tutorId || found.status !== "Draft") throw new ApiError("FORBIDDEN", "Only your own drafts can be deleted.");
    writeKey(CREATED_KEY, readKey(CREATED_KEY, EMPTY_LIST).filter((s) => s.id !== submissionId));
  },
  getSubmission(submissionId) {
    return review.listSubmissions().find((s) => s.id === submissionId) ?? null;
  },
  /** Admin forwards a submission to a Content Checker (M3-FE-2). */
  async forwardToChecker(submissionId, checkerId) {
    await wait();
    const current = requireSubmission(submissionId);
    if (current.status !== "Submitted") throw new ApiError("INVALID_STATE", "Only newly submitted content can be forwarded.");
    if (!contentCheckers.some((c) => c.id === checkerId)) throw new ApiError("VALIDATION_ERROR", "Choose a Content Checker.");
    governance.team.ensureRoom(checkerId, current);
    patchSubmission(submissionId, { status: "WithChecker", checkerId, assignedAt: new Date().toISOString(), reviewedLessons: [] });
    notify(tutorUserId(current.tutorId), { category: "content", title: `“${current.title}” is now with a Content Checker`, href: "/studio/content" });
    notify(checkerId, { category: "content", title: `New content assigned to you: ${current.title}`, href: `/checker/review/${submissionId}` });
  },
  /** The assigned Checker ticks a course lesson as reviewed, or unticks it (owner's request, 2026-12-15). */
  async markLesson(submissionId, checkerId, lesson, reviewed) {
    await wait(80);
    const current = requireSubmission(submissionId);
    if (current.checkerId !== checkerId) throw new ApiError("FORBIDDEN", "Only the assigned Content Checker can review this submission.");
    if (current.status !== "WithChecker" || current.type !== "Course") throw new ApiError("INVALID_STATE", "Only a course waiting for your review has lessons to tick.");
    if (!lessonKeysOf(current).includes(lesson)) throw new ApiError("VALIDATION_ERROR", "That lesson is not part of this course.");
    const rest = (current.reviewedLessons ?? []).filter((k) => k !== lesson);
    patchSubmission(submissionId, { reviewedLessons: reviewed ? [...rest, lesson] : rest });
  },
  /** The Admin marks work urgent: it goes first in the Admin's and the Checker's queues (owner's request, 2026-12-15). */
  async setUrgent(submissionId, urgent) {
    await wait(80);
    const current = requireSubmission(submissionId);
    if (!["Submitted", "WithChecker", "AwaitingAdmin"].includes(current.status)) throw new ApiError("INVALID_STATE", "Only content still under review can be marked urgent.");
    patchSubmission(submissionId, { urgent: Boolean(urgent) });
    if (urgent && current.status === "WithChecker" && current.checkerId) notify(current.checkerId, { category: "content", title: `Urgent review: ${current.title}`, body: "The administrator asked for this review first.", href: `/checker/review/${submissionId}` });
  },
  /** Assigned checker records a recommendation and comments, returning it to the admin (M3-FE-3, M3-FE-4). */
  async submitRecommendation(submissionId, checkerId, input) {
    await wait();
    const current = requireSubmission(submissionId);
    if (current.checkerId !== checkerId) throw new ApiError("FORBIDDEN", "Only the assigned Content Checker can review this submission.");
    if (current.status !== "WithChecker") throw new ApiError("INVALID_STATE", "This submission is no longer waiting for your review.");
    const errors = validateReview(input);
    if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "The review is incomplete.", errors);
    patchSubmission(submissionId, {
      status: "AwaitingAdmin",
      recommendation: input.recommendation,
      checkerComments: input.comments.trim(),
      reviewedAt: new Date().toISOString(),
    });
    notify(adminIds(), { category: "content", title: `Review recommendation received: ${current.title}`, body: `Recommendation: ${input.recommendation}`, href: "/admin/approvals" });
  },
  /** Edit published content (M3-FE-8): the open revision, or a new Draft copy. The published version stays live meanwhile. */
  async revise(tutorId, submissionId) {
    await wait();
    const original = requireSubmission(submissionId);
    if (original.tutorId !== tutorId) throw new ApiError("FORBIDDEN", "You can only edit your own content.");
    if (original.status !== "Published" || original.revisionOf) throw new ApiError("INVALID_STATE", "Only published content is edited this way.");
    const open = review.listSubmissions().find((s) => s.revisionOf === submissionId && s.status !== "Removed");
    if (open) return open;
    const copy = { ...original, ...EMPTY_SUBMISSION, id: `sub-${Date.now().toString(36)}`, status: "Draft", submittedAt: null, revisionOf: submissionId };
    writeKey(CREATED_KEY, [copy, ...readKey(CREATED_KEY, EMPTY_LIST)]);
    return copy;
  },
  /**
   * Admin decision after the checker's recommendation (M3-FE-5, working assumption D3):
   * "Publish" only after an Approve recommendation; "Return" sends it back to the tutor
   * with a note; "Reassign" sends it to a checker (another, or the same one again) for a fresh review.
   */
  async decide(submissionId, input) {
    await wait();
    const current = requireSubmission(submissionId);
    // The Admin decides at any review stage (D3 as revised 2026-12-12); a decision without a Checker's Approve is "direct".
    if (!["Submitted", "WithChecker", "AwaitingAdmin"].includes(current.status)) throw new ApiError("INVALID_STATE", "This content is not waiting for a decision.");
    // Bound to the version the Admin looked at: a withdrawn and resubmitted edit must be opened again.
    if (input.submittedAt && input.submittedAt !== current.submittedAt) throw new ApiError("INVALID_STATE", "The Tutor changed this submission after you opened it. Open it again to see the latest version.");
    const errors = validateDecision(input, current, contentCheckers);
    if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", Object.values(errors)[0], errors);
    if (input.decision === "Reassign") governance.team.ensureRoom(input.checkerId, current);
    const decidedAt = new Date().toISOString();
    const directDecision = current.status !== "AwaitingAdmin" || (input.decision === "Publish" && current.recommendation !== "Approve");
    if (input.decision !== "Reassign" && current.status === "WithChecker" && current.checkerId) {
      notify(current.checkerId, { category: "content", title: `Review no longer needed: ${current.title}`, body: "The administrator decided on this content directly.", href: "/checker/queue" });
    }
    if (input.decision !== "Reassign" && current.status === "AwaitingAdmin" && current.checkerId && current.recommendation) {
      notify(current.checkerId, { category: "content", title: `“${current.title}” was ${input.decision === "Publish" ? "published" : "returned to the Tutor"}`, body: `You recommended ${current.recommendation === "Approve" ? "approval" : "rejection"}.`, href: "/checker/history" });
    }
    const tutorUser = tutorUserId(current.tutorId);
    const original = input.decision === "Publish" && current.revisionOf ? review.getSubmission(current.revisionOf) : null;
    // An edit is never published on its own: without its live original it can only be returned.
    if (input.decision === "Publish" && current.revisionOf && original?.status !== "Published") throw new ApiError("INVALID_STATE", "The published version of this content was removed, so these changes can't be published. Decline them instead.");
    if (original) {
      // An approved edit is applied to the live original, and the copy is dropped.
      patchSubmission(original.id, { ...Object.fromEntries(REVISED_FIELDS.map((k) => [k, current[k]])), adminNote: input.note?.trim() || null, decidedAt, directDecision });
      writeKey(CREATED_KEY, readKey(CREATED_KEY, EMPTY_LIST).filter((s) => s.id !== submissionId));
      notify(tutorUser, { category: "content", title: `Your changes to “${current.title}” were published`, href: "/studio/content" });
      return;
    }
    if (input.decision === "Publish") {
      patchSubmission(submissionId, { status: "Published", urgent: false, adminNote: input.note?.trim() || null, decidedAt, directDecision });
      notify(tutorUser, { category: "content", title: `“${current.title}” was published`, body: "It is live now, and learners can find it.", href: "/studio/content" });
    }
    if (input.decision === "Return") {
      // Declined: the Admin's message, or else the Checker's remarks, is sent to the Tutor.
      const message = input.note?.trim() || (current.status === "AwaitingAdmin" ? current.checkerComments : "") || "";
      patchSubmission(submissionId, { status: "Rejected", urgent: false, reviewedLessons: [], adminNote: message, decidedAt, directDecision });
      notify(tutorUser, { category: "content", title: `“${current.title}” was declined`, body: message, href: "/studio/content" });
    }
    if (input.decision === "Reassign") {
      patchSubmission(submissionId, { status: "WithChecker", checkerId: input.checkerId, assignedAt: decidedAt, reviewedLessons: [], recommendation: null, checkerComments: null, reviewedAt: null });
      notify(input.checkerId, { category: "content", title: `New content assigned to you: ${current.title}`, href: `/checker/review/${submissionId}` });
    }
  },
};

/** What an edit of published content may change; the id and counters stay with the original. */
const REVISED_FIELDS = ["title", "description", "categoryId", "level", "priceMinor", "sections", "file", "thumbnail", "subtitles", "notes", "durationSec", "chapters"];

function requireSubmission(submissionId) {
  const found = review.getSubmission(submissionId);
  if (!found) throw new ApiError("NOT_FOUND", "The submission could not be found.");
  return found;
}

function patchSubmission(submissionId, patch) {
  const overrides = readKey(REVIEW_KEY, EMPTY_OBJECT);
  writeKey(REVIEW_KEY, { ...overrides, [submissionId]: { ...overrides[submissionId], ...patch } });
}


/* ───────────── Subtitles, language preference and AskTutor (M6, M7) ───────────── */

export const subtitles = {
  listLanguages: () => SUBTITLE_LANGUAGES,
  /** Sample cues spread evenly across the lesson. Unsupported languages are rejected (M7-FE-2). */
  getTrack(code, durationSec) {
    const language = SUBTITLE_LANGUAGES.find((l) => l.code === code);
    if (!language) throw new ApiError("UNSUPPORTED_LANGUAGE", "That subtitle language is not supported.");
    const length = Math.max(durationSec, SAMPLE_CUES.length) / SAMPLE_CUES.length;
    return {
      language,
      cues: SAMPLE_CUES.map((cue, i) => ({ id: `cue-${i + 1}`, start: i * length, end: (i + 1) * length, text: cue[code] })),
    };
  },
};

export const preferences = {
  languageKey: (userId) => `tutorial-com:pref-language:${userId}`,
  /** Saves the preferred subtitle language; "off" turns subtitles off. */
  setLanguage(userId, code) {
    if (code !== "off" && !SUBTITLE_LANGUAGES.some((l) => l.code === code)) throw new ApiError("UNSUPPORTED_LANGUAGE", "That language is not supported.");
    writeKey(preferences.languageKey(userId), code);
  },
};

export const ASK_MAX_LENGTH = 500;
const chatKey = (userId, lessonId) => `tutorial-com:asktutor:${userId}:${lessonId}`;
const THREADS_KEY = "tutorial-com:asktutor-threads";

/** Mock AskTutor. Replies are canned and say so; no AI service is connected (M6, Phase 5). */
export const askTutor = {
  mock: true,
  getHistory: (userId, lessonId) => readKey(chatKey(userId, lessonId), EMPTY_LIST),
  /** Related courses suggested beside the chat (M6-FE-5, working assumption: same catalog relevance as M8-FE-5). */
  recommend: (courseId) => (courseId ? catalog.listRelated(courseId, 2) : EMPTY_LIST),
  async ask(userId, lesson, { question, phrase, language = "en" }) {
    await wait(600);
    const replyLanguage = SUBTITLE_LANGUAGES.find((l) => l.code === language);
    if (!replyLanguage) throw new ApiError("UNSUPPORTED_LANGUAGE", "That reply language is not supported.");
    const text = question?.trim() ?? "";
    if (!text) throw new ApiError("VALIDATION_ERROR", "Type a question first.");
    if (text.length > ASK_MAX_LENGTH) throw new ApiError("VALIDATION_ERROR", `Keep your question under ${ASK_MAX_LENGTH} characters.`);
    const now = Date.now();
    const tag = language === "en" ? "" : ` (Sample reply language: ${replyLanguage.label}. A real AI service would answer in it.)`;
    const answer = phrase
      ? `Sample reply: a real answer would explain “${phrase}” using the context of “${lesson.title}”. AskTutor is not connected to an AI service yet.`
      : `Sample reply: a real answer to your question about “${lesson.title}” will appear here once AskTutor is connected to an AI service.`;
    const taggedAnswer = answer + tag;
    const history = askTutor.getHistory(userId, lesson.id);
    writeKey(chatKey(userId, lesson.id), [
      ...history,
      { id: `m-${now}-q`, role: "user", text, phrase: phrase ?? null },
      { id: `m-${now}-a`, role: "assistant", text: taggedAnswer, rating: null },
    ]);
  },
  /** Demo general chats, kept in this browser. Sample answers link matching sample courses (M6-FE-5). */
  threads: async () => readKey(THREADS_KEY, EMPTY_LIST),
  async threadMessages(threadId) {
    const thread = readKey(THREADS_KEY, EMPTY_LIST).find((t) => t.id === threadId);
    if (!thread) throw new ApiError("NOT_FOUND", "That chat could not be found.");
    return { thread, items: readKey(`${THREADS_KEY}:${threadId}`, EMPTY_LIST) };
  },
  async chat({ threadId = null, question, language = "en" }) {
    await wait(600);
    const text = question?.trim() ?? "";
    if (!text) throw new ApiError("VALIDATION_ERROR", "Type a question first.");
    if (text.length > ASK_MAX_LENGTH) throw new ApiError("VALIDATION_ERROR", `Keep your question under ${ASK_MAX_LENGTH} characters.`);
    if (!SUBTITLE_LANGUAGES.some((l) => l.code === language)) throw new ApiError("UNSUPPORTED_LANGUAGE", "That reply language is not supported.");
    const threads = readKey(THREADS_KEY, EMPTY_LIST);
    let thread = threadId ? threads.find((t) => t.id === threadId) : null;
    if (threadId && !thread) throw new ApiError("NOT_FOUND", "That chat could not be found.");
    const now = Date.now();
    thread = { ...(thread ?? { id: `t-${now.toString(36)}`, title: text.length > 60 ? `${text.slice(0, 57)}…` : text }), updatedAt: new Date(now).toISOString() };
    const picks = catalog.listCourses({ q: text.split(/\s+/).find((w) => w.length > 3) ?? "" }).slice(0, 2);
    const links = (picks.length ? picks : catalog.listTrending(2)).map((c) => `- [${c.title}](/courses/${c.id})`).join("\n");
    const answer = `Sample reply: a real AI answer to your question will appear here once AskTutor is connected to an AI service.\n\nCourses on Tutorial.com you could try:\n${links}`;
    const items = [
      { id: `m-${now}-q`, role: "user", text },
      { id: `m-${now}-a`, role: "assistant", text: answer, rating: null },
    ];
    writeKey(`${THREADS_KEY}:${thread.id}`, [...readKey(`${THREADS_KEY}:${thread.id}`, EMPTY_LIST), ...items]);
    writeKey(THREADS_KEY, [thread, ...threads.filter((t) => t.id !== thread.id)]);
    return { thread, items };
  },
  async deleteThread(threadId) {
    writeKey(THREADS_KEY, readKey(THREADS_KEY, EMPTY_LIST).filter((t) => t.id !== threadId));
    writeKey(`${THREADS_KEY}:${threadId}`, EMPTY_LIST);
  },
  /** Stores a rating for an AI response; unsupported values are rejected (M6-FE-7). */
  rate(userId, lessonId, messageId, rating) {
    if (rating !== "helpful" && rating !== "not-helpful") throw new ApiError("VALIDATION_ERROR", "Unsupported rating.");
    const history = askTutor.getHistory(userId, lessonId);
    if (!history.some((m) => m.id === messageId && m.role === "assistant")) throw new ApiError("NOT_FOUND", "That response could not be found.");
    writeKey(chatKey(userId, lessonId), history.map((m) => (m.id === messageId ? { ...m, rating } : m)));
  },
  chatKey,
};

/** Notifies listeners when mock state changes (used by the client hooks). */
const finance = createFinanceApi({
  allUsers,
  readPayments: (userId) => readLearning(userId),
  listTutorCourses: (tutorId) => catalog.listByTutor(tutorId),
  adminIds,
  tutorUserId,
  notify,
  activity: account.activity,
});
export const { withdrawals } = finance;
/** Tutors' reach for the Admin's list: followers (owner's request, 2026-12-14), and learners across their courses. */
const reachCache = new WeakMap();
export const users = {
  ...finance.users,
  list(actor) {
    const base = finance.users.list(actor);
    if (!reachCache.has(base)) {
      reachCache.set(
        base,
        base.map((u) => {
          if (!u.tutorId) return u;
          const mine = catalog.listByTutor(u.tutorId);
          return { ...u, followers: engage.follows.count(u.tutorId), learners: mine.reduce((n, c) => n + (c.enrolledCount ?? 0), 0), courses: mine.length };
        }),
      );
    }
    return reachCache.get(base);
  },
};
/** A Tutor's published course or video by id (where a follow came from), or null. */
const tutorContent = (id, tutorId) => {
  const course = catalog.getCourse(id);
  if (course?.tutorId === tutorId) return { title: course.title, type: "Course" };
  const video = publishedVideos().find((v) => v.id === id && v.tutorId === tutorId);
  return video ? { title: video.title, type: "Video" } : null;
};
export const engage = createEngageApi({ allUsers, isPrivate: (id) => !account.settings.get(id).privacy.profileVisible, contentTitle: tutorContent });
/** Student checkout plus the Admin and Tutor payment reads (M10-FE-1/2/7). */
export const payments = { available: true, ...checkoutApi, ...finance.payments };

/** The monetization policy (K12). In the demo it is kept in this browser; the real API keeps it on the server (see http/index.js). */
export const policy = {
  async save(values) {
    return savePolicy(values);
  },
  async reset() {
    resetPolicy();
  },
};

/**
 * Tutor analytics (M9-FE-2). The demo has only the sample catalog's views and enrollments; engagement it does not record is
 * null, so the dashboard shows it as not recorded instead of a made-up zero.
 */
export const analytics = {
  // The demo records no views per day, so the range and item options change nothing here.
  async tutor(tutorId, _options) {
    const gained = new Map(engage.follows.sources(tutorId).map((s) => [s.contentId, s.followers]));
    const items = catalog.listByTutor(tutorId).map((c) => ({ id: c.id, type: "Course", title: c.title, lessonCount: c.lessonCount, views: c.views, enrollments: c.enrolledCount, completions: null, averageProgress: null, likes: null, comments: null, askTutorQuestions: null, followersGained: gained.get(c.id) ?? 0 }));
    const sum = (key) => items.reduce((total, r) => total + r[key], 0);
    return { items, totals: { published: items.length, views: sum("views"), enrollments: sum("enrollments"), completions: null, likes: null, comments: null, askTutorQuestions: null, followersGained: sum("followersGained") } };
  },
};

/** Staff management for the Admin (Content Checker accounts). */
const governance = createGovernanceApi({ allUsers, notify, activity: account.activity, review, catalog, learning, patchSubmission, contentCheckers });
export const { team, moderation, courseReviews } = governance;
/** Removing a Tutor's account takes their content down too, so it lives with the appeals. */
const userAdmin = { ...users, remove: governance.accounts.remove, reactivate: async (userId) => (suspensions()[userId]?.accountRemovedAt ? governance.accounts.restore(userId) : users.reactivate(userId)) };
/** Rankings by weighted rating (IMDb formula, m = 5): the demo uses this browser's ratings. Mirrors GET /admin/rankings. */
const RANK_MIN_VOTES = 5;
export const rankings = {
  async list() {
    const all = catalog.listCourses({});
    const rows = all.map((c) => ({ c, r: courseReviews.summary(c.id) }));
    const votes = rows.reduce((n, x) => n + x.r.count, 0);
    const mean = votes ? rows.reduce((n, x) => n + x.r.average * x.r.count, 0) / votes : 0;
    const weighted = (avg, v) => (v ? (v / (v + RANK_MIN_VOTES)) * avg + (RANK_MIN_VOTES / (v + RANK_MIN_VOTES)) * mean : 0);
    const round = (n) => Math.round(n * 100) / 100;
    const courses = rows
      .map(({ c, r }) => ({ id: c.id, title: c.title, tutorName: c.tutor?.name ?? "", tutorId: c.tutorId, average: r.average, ratings: r.count, score: round(weighted(r.average, r.count)), learners: c.enrolledCount ?? 0, views: c.views ?? 0, categoryId: c.categoryId ?? null, level: c.level ?? null, priceMinor: c.priceMinor ?? 0, publishedAt: c.publishedAt ?? null }))
      .toSorted((a, b) => b.score - a.score || b.ratings - a.ratings || b.learners - a.learners);
    const byTutor = new Map();
    for (const c of courses) {
      const t = byTutor.get(c.tutorId) ?? { id: c.tutorId, name: c.tutorName, courses: 0, ratings: 0, sum: 0, learners: 0, views: 0, best: null };
      byTutor.set(c.tutorId, { ...t, courses: t.courses + 1, ratings: t.ratings + c.ratings, sum: t.sum + c.average * c.ratings, learners: t.learners + c.learners, views: t.views + c.views, best: t.best ?? c.title });
    }
    const tutors = [...byTutor.values()]
      .map(({ sum, ...t }) => ({ ...t, average: t.ratings ? round(sum / t.ratings) : 0, score: round(weighted(t.ratings ? sum / t.ratings : 0, t.ratings)) }))
      .toSorted((a, b) => b.score - a.score || b.ratings - a.ratings || b.learners - a.learners);
    return { minVotes: RANK_MIN_VOTES, mean: round(mean), courses: courses.map((c, i) => ({ rank: i + 1, ...c })), tutors: tutors.map((t, i) => ({ rank: i + 1, ...t })) };
  },
};
export const staff = {
  ...createStaffApi({ allUsers, usersKey: USERS_KEY, grantsKey: GRANTS_KEY, activity: account.activity, listSubmissions: () => review.listSubmissions(), notify, warningCount: (id) => governance.staffExtras.warningCount(id) }),
  ...governance.staffExtras,
};

export const mockApi = { staff, team, moderation, courseReviews, rankings, analytics, policy, catalog, auth, learning, payments, withdrawals, users: userAdmin, engage, review, uploads, subtitles, preferences, askTutor, tutorApplications, ...account, subscribe };
