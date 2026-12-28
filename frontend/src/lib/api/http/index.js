import { readKey, subscribe as subscribeStorage } from "@/lib/storage/localStore";
import { ApiError } from "../errors";
import { DEFAULT_SETTINGS } from "../mock/account";
import { mockApi } from "../mock";
import { POLICY_KEY, validatePolicy } from "@/lib/monetization";
import { httpCatalog } from "./catalog";
import { httpEngage } from "./engage";
import { httpLearning } from "./learning";
import { httpUploads } from "./uploads";
import { httpAskTutor } from "./asktutor";
import { cacheKey, clearCache, hydrate, putCache, refresh, request, SESSION_KEY } from "./remote";
import { pulse } from "./pulse";

/**
 * HTTP adapter: the mock adapter's interface, backed by backend/api (paths under /api/v1). Synchronous reads come from the
 * server-mirrored cache in ./remote.js, which hydrate() fills after sign-in. Videos and subtitles are uploaded to the API's
 * local storage (see ./uploads.js) and stream back from it.
 */
const EMPTY_LIST = Object.freeze([]);
const NO_PROFILE = Object.freeze({ headline: "", bio: "", picture: null });

/**
 * Modules wired to backend/api. Everything else falls back to the mock adapter until its API module exists, so the
 * app stays usable while the backend is built module by module (wired: catalog M8, learning M5, engagement M4; still mock: payments and
 * withdrawals M10, subtitles M7, AskTutor M6).
 */
const wired = {
  subscribe: subscribeStorage,
  catalog: httpCatalog,
  learning: httpLearning,
  engage: httpEngage,
  uploads: httpUploads,
  askTutor: httpAskTutor,
  /** Tutor analytics counted on the server from stored records, own content only (M9-FE-2, M9-FE-5). */
  /** Tutor analytics (M9-FE-2). days: 7, 30 or 90; contentId narrows views per day to one published item. */
  analytics: {
    tutor: (_tutorId, { days = 30, contentId } = {}) => request(`/analytics/tutor?days=${days}${contentId ? `&contentId=${encodeURIComponent(contentId)}` : ""}`),
  },
  /**
   * Money (M10). No payment provider is configured, so no payment can exist: purchases are refused, and the lists are
   * empty. The sample rows the demo mode shows are never used here. Real payments and withdrawals come with the provider.
   */
  payments: {
    available: false,
    listAll: () => EMPTY_LIST,
    listForTutor: () => EMPTY_LIST,
    checkout: async () => {
      throw new ApiError("PAYMENTS_UNAVAILABLE", "Card payments are not enabled yet: no payment provider is configured. Nothing was charged.");
    },
  },
  withdrawals: {
    key: cacheKey("withdrawals"),
    listMine: () => EMPTY_LIST,
    listAll: () => EMPTY_LIST,
    request: async () => {
      throw new ApiError("PAYOUTS_UNAVAILABLE", "Withdrawals are not available yet: no payments are recorded and no payout process is configured.");
    },
    decide: async () => {
      throw new ApiError("NOT_FOUND", "The withdrawal request could not be found.");
    },
  },
  /** The monetization policy lives on the server; the screens read the mirrored copy (K12). Values are provisional (TBD-01). */
  policy: {
    async save(values) {
      const errors = validatePolicy(values);
      if (Object.keys(errors).length) return errors;
      putCache(POLICY_KEY, await request("/policy/monetization", { method: "PUT", body: { thresholdViews: values.thresholdViews, tutorShareBp: values.tutorSharePercent * 100, minWithdrawalMinor: values.minWithdrawalMinor } }));
      return {};
    },
    async reset() {
      putCache(POLICY_KEY, await request("/policy/monetization", { method: "DELETE", body: {} }));
    },
  },
  /** The Admin's user list is the real accounts (M1-FE-4, K05), filled at sign-in. */
  users: {
    list: (actor) => (actor?.roles?.includes("admin") ? readKey(cacheKey("adminusers"), EMPTY_LIST) : EMPTY_LIST),
    /** Suspend (with a reason) or reactivate an account (K07). The server refuses Administrator accounts. */
    suspend: async (userId, reason) => {
      await request(`/admin/users/${encodeURIComponent(userId)}/suspend`, { method: "POST", body: { reason } });
      await refresh.adminUsers();
    },
    /** Remove a Tutor's account: it closes and their content comes down; reactivating brings both back. */
    remove: async (_actor, userId, reason) => {
      await request(`/admin/users/${encodeURIComponent(userId)}/remove`, { method: "POST", body: { reason } });
      await Promise.all([refresh.adminUsers(), refresh.content(), httpCatalog.load()]);
    },
    /** `removed` says what the Admin saw: true restores a removed account, false lifts a suspension. */
    reactivate: async (userId, { removed = false } = {}) => {
      await request(`/admin/users/${encodeURIComponent(userId)}/reactivate`, { method: "POST", body: { removed } });
      await Promise.all([refresh.adminUsers(), refresh.content(), httpCatalog.load()]);
    },
  },
  /** Content Checker accounts, managed by the Admin. The API refuses everyone else. */
  staff: {
    list: async () => (await request("/admin/staff")).staff,
    activity: async (_actor, id) => (await request(`/admin/staff/${encodeURIComponent(id)}/activity`)).items,
    create: async (_actor, body) => (await request("/admin/staff", { method: "POST", body })).member,
    update: async (_actor, id, body) => (await request(`/admin/staff/${encodeURIComponent(id)}`, { method: "PATCH", body })).member,
    remove: async (_actor, id, reason) => (await request(`/admin/staff/${encodeURIComponent(id)}/remove`, { method: "POST", body: { reason } })).member,
    restore: async (_actor, id) => (await request(`/admin/staff/${encodeURIComponent(id)}/restore`, { method: "POST", body: {} })).member,
    setPassword: async (_actor, id, password) => (await request(`/admin/staff/${encodeURIComponent(id)}/password`, { method: "POST", body: { password } })).member,
    requests: async () => (await request("/admin/staff/requests")).items,
    decideRequest: async (_actor, id, body) => (await request(`/admin/staff/requests/${encodeURIComponent(id)}/decide`, { method: "POST", body })).request,
    warnings: async (_actor, id) => (await request(`/admin/staff/${encodeURIComponent(id)}/warnings`)).items,
    clearWarnings: async (_actor, id, reason) => (await request(`/admin/staff/${encodeURIComponent(id)}/warnings/clear`, { method: "POST", body: { reason } })).member,
    removeWarning: async (_actor, id, warningId, reason) => (await request(`/admin/staff/${encodeURIComponent(id)}/warnings/${encodeURIComponent(warningId)}/remove`, { method: "POST", body: { reason } })).member,
  },
  /** Courses and Tutors ranked by weighted rating (Admin). */
  rankings: {
    list: async () => request("/admin/rankings"),
  },
  /** Checkers' workload and warnings (Admins), a Checker's own warnings, and Checkers' requests to the Admin. */
  team: {
    listCheckers: async () => request("/team/checkers"),
    checkerWarnings: async (_actor, id) => (await request(`/team/checkers/${encodeURIComponent(id)}/warnings`)).items,
    warnChecker: async (_actor, id, reason) => {
      const result = await request(`/team/checkers/${encodeURIComponent(id)}/warnings`, { method: "POST", body: { reason } });
      await refresh.checkers();
      return result;
    },
    myWarnings: async () => request("/team/warnings/mine"),
    myRequests: async () => (await request("/team/requests/mine")).items,
    sendRequest: async (_actor, body) => (await request("/team/requests", { method: "POST", body })).request,
  },
  /** Reports and appeals (YouTube-like moderation). */
  moderation: {
    report: async (_actor, body) => {
      await request("/reports", { method: "POST", body });
    },
    cases: async () => request("/moderation/cases"),
    caseDetail: async (_actor, id) => request(`/moderation/cases/${encodeURIComponent(id)}`),
    forward: async (_actor, id, body) => request(`/moderation/cases/${encodeURIComponent(id)}/forward`, { method: "POST", body }),
    assigned: async () => (await request("/reports/assigned")).items,
    giveOpinion: async (_actor, id, body) => {
      await request(`/reports/assigned/${encodeURIComponent(id)}/opinion`, { method: "POST", body });
    },
    allow: async (_actor, id, reason) => {
      await request(`/moderation/cases/${encodeURIComponent(id)}/allow`, { method: "POST", body: { reason } });
    },
    warnTutor: async (_actor, id, reason) => {
      await request(`/moderation/cases/${encodeURIComponent(id)}/warn`, { method: "POST", body: { reason } });
    },
    remove: async (_actor, id, reason) => {
      await request(`/moderation/cases/${encodeURIComponent(id)}/remove`, { method: "POST", body: { reason } });
      await refresh.content();
      await httpCatalog.load();
    },
    contentAppeals: async (_actor, contentId) => request(`/content/${encodeURIComponent(contentId)}/appeals`),
    appeal: async (_actor, contentId, message) => {
      const { appeal } = await request(`/content/${encodeURIComponent(contentId)}/appeals`, { method: "POST", body: { message } });
      await refresh.content(); // the content is no longer due for deletion
      return appeal;
    },
    appeals: async () => (await request("/moderation/appeals")).items,
    /** kind "account" answers the appeal of a removed account; otherwise it is about one piece of content. */
    decideAppeal: async (_actor, id, { kind, ...body }) => {
      await request(`/moderation/${kind === "account" ? "account-appeals" : "appeals"}/${encodeURIComponent(id)}/decide`, { method: "POST", body });
      if (kind === "account") await refresh.adminUsers();
      await refresh.content();
      await httpCatalog.load();
    },
  },
  /** Course ratings: the public average comes with each course (course.rating); comments are for the Tutor and Admins. */
  courseReviews: {
    summary: () => null,
    mine: async (_actor, courseId) => request(`/course-reviews/${encodeURIComponent(courseId)}/mine`),
    save: async (_actor, courseId, body) => {
      const result = await request(`/course-reviews/${encodeURIComponent(courseId)}/mine`, { method: "PUT", body });
      await httpCatalog.load();
      return result;
    },
    list: async (_actor, courseId) => request(`/course-reviews/${encodeURIComponent(courseId)}`),
    deleteComment: async (_actor, courseId, reviewId, reason) => {
      await request(`/course-reviews/${encodeURIComponent(courseId)}/comments/${encodeURIComponent(reviewId)}`, { method: "DELETE", body: { reason } });
    },
  },
  hydrate,
  pulse,
  auth: {
    signsInOnVerify: false,
    listDemoUsers: () => [],
    login: async (credentials) => (await request("/auth/login", { method: "POST", body: credentials })).user,
    /** Appeal a removed account with the token from the ACCOUNT_REMOVED answer. Returns the removal with its appeals. */
    appealRemoval: (body) => request("/auth/account-appeal", { method: "POST", body }),
    /** Sign in with Google: whether it is set up, then the one-time code and PKCE verifier from /google-callback. */
    googleConfig: () => request("/auth/google/config").catch(() => ({ enabled: false })),
    signInWithGoogle: async ({ code, verifier }) => (await request("/auth/google", { method: "POST", body: { code, verifier } })).user,
    signup: async (data) => {
      const { email } = await request("/auth/register", { method: "POST", body: data });
      return { email, name: data.name.trim(), emailVerified: false, roles: ["student"] };
    },
    logout: async () => {
      try {
        await request("/auth/logout", { method: "POST" });
      } catch {
        // the cookies are cleared by the server when it can be reached; either way this browser forgets the user
      } finally {
        clearCache();
      }
    },
    /** Ends every other device's session; this device gets a fresh one (M1-FE-5). */
    logoutAll: async () => {
      await request("/auth/logout-all", { method: "POST" });
    },
    /** Permanently deletes the account after a password check (G12). */
    deleteAccount: async (password) => {
      await request("/account", { method: "DELETE", body: { password } });
      clearCache();
    },
    findUser: () => null, // the server decides roles; hydrate() signs out a dead session
    usersKey: "tutorial-com:http:users",
    grantsKey: "tutorial-com:http:grants",
    outboxKey: "tutorial-com:http:outbox",
    listDevMessages: () => [],
    /** Pulls the server's development mailbox (only exists when no email service is configured). Returns false once it is known to be unavailable. */
    fetchDevMailbox: async (email) => {
      try {
        const { messages } = await request(`/dev/mailbox?email=${encodeURIComponent(email)}`);
        putCache(cacheKey("outbox"), messages);
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.code === "NETWORK") return true; // transient: keep trying
        putCache(cacheKey("outbox"), []);
        return false;
      }
    },
    verifyEmail: async (email, code) => (await request("/auth/verify-email", { method: "POST", body: { email, code } })).user,
    resendVerification: (email) => request("/auth/verify-email/resend", { method: "POST", body: { email } }),
    /** Needs the current password (M2-FE-4). The server signs out other devices and keeps this session. */
    /** Step 1 of a password change: the current password asks for a 6-digit code sent to the account's email. */
    requestPasswordCode: ({ currentPassword }) => request("/auth/change-password/code", { method: "POST", body: { currentPassword } }),
    /** Step 2: the code and the new password change it; other devices are signed out. */
    changePassword: ({ currentPassword, newPassword, code }) => request("/auth/change-password", { method: "POST", body: { currentPassword, newPassword, code } }).then(() => refresh.activity(readKey(SESSION_KEY, null)?.user.id)),
    /** Changing the account email (M2-FE-4): password, then a code sent to the new address. Other devices are signed out. */
    emailChange: {
      pending: async () => (await request("/auth/change-email")).pendingEmail,
      start: async (newEmail, password) => (await request("/auth/change-email", { method: "POST", body: { newEmail, password } })).pendingEmail,
      resend: () => request("/auth/change-email/resend", { method: "POST", body: {} }),
      cancel: () => request("/auth/change-email", { method: "DELETE", body: {} }),
      async confirm(code) {
        const { user } = await request("/auth/change-email/confirm", { method: "POST", body: { code } });
        const session = readKey(SESSION_KEY, null);
        if (session) putCache(SESSION_KEY, { ...session, user: { ...session.user, ...user } });
        return user;
      },
    },
    revertEmail: async (token) => (await request("/auth/revert-email", { method: "POST", body: { token } })).email,
    requestPasswordReset: (email) => request("/auth/forgot-password", { method: "POST", body: { email } }),
    checkResetToken: (token) => request("/auth/reset-password/check", { method: "POST", body: { token } }).then(() => true, () => false),
    resetPassword: (token, password) => request("/auth/reset-password", { method: "POST", body: { token, password } }),
  },
  tutorApplications: {
    key: cacheKey("applications"),
    listAll: () => readKey(cacheKey("applications"), EMPTY_LIST),
    getMine: (userId) => readKey(cacheKey("applications"), EMPTY_LIST).find((a) => a.userId === userId) ?? null,
    async submit(_user, input) {
      const created = await request("/tutor-applications", { method: "POST", body: input });
      await refresh.applications();
      return created;
    },
    async decide(id, { decision, note, criteriaMet = [] }) {
      await request(`/tutor-applications/${id}/decision`, { method: "POST", body: { decision, note, criteriaMet } });
      await refresh.applications();
      await refresh.adminUsers(); // an approval adds the Tutor role
    },
    async remove(id) {
      await request(`/tutor-applications/${encodeURIComponent(id)}`, { method: "DELETE", body: {} });
      await refresh.applications();
    },
  },
  review: {
    listCheckers: () => readKey(cacheKey("checkers"), EMPTY_LIST),
    listSubmissions: () => readKey(cacheKey("content"), EMPTY_LIST),
    getSubmission: (id) => readKey(cacheKey("content"), EMPTY_LIST).find((c) => c.id === id) ?? null,
    forwardToChecker: async (submissionId, checkerId) => {
      await request(`/reviews/${submissionId}/assign`, { method: "POST", body: { checkerId } });
      await refresh.content();
      await refresh.checkers();
    },
    saveSubmission: async (_tutorId, input, { submit = false } = {}) => {
      const { id, ...fields } = input;
      const saved = await request(id ? `/content/${id}` : "/content", { method: id ? "PUT" : "POST", body: { ...fields, submit } });
      await refresh.content();
      return saved;
    },
    /** Edit published content (M3-FE-8): the open revision, or a new Draft copy; the live version stays until the edit is published. */
    revise: async (_tutorId, id) => {
      const revision = await request(`/content/${id}/revise`, { method: "POST", body: {} });
      await refresh.content();
      return revision;
    },
    /** Withdraw an edit that is still under review back to a Draft (owner's request, 2026-12-15). */
    withdraw: async (_tutorId, id) => {
      const draft = await request(`/content/${id}/withdraw`, { method: "POST", body: {} });
      await refresh.content();
      return draft;
    },
    deleteDraft: async (_tutorId, id) => {
      await request(`/content/${id}`, { method: "DELETE", body: {} });
      await refresh.content();
    },
    remove: async (_actor, id, { reason } = {}) => {
      await request(`/content/${id}`, { method: "DELETE", body: { reason: reason ?? "" } });
      await refresh.content();
      await httpCatalog.load();
    },
    /** An Admin deletes removed content for good, with its files (owner's request, 2026-12-28). */
    deleteForever: async (_actor, id) => {
      await request(`/content/${id}/permanent`, { method: "DELETE", body: {} });
      await refresh.content();
    },
    markLesson: async (submissionId, _checkerId, lesson, reviewed) => {
      await request(`/reviews/${submissionId}/lessons`, { method: "PUT", body: { lesson, reviewed } });
      await refresh.content();
    },
    setUrgent: async (submissionId, urgent) => {
      await request(`/reviews/${submissionId}/urgent`, { method: "PUT", body: { urgent } });
      await refresh.content();
    },
    submitRecommendation: async (submissionId, _checkerId, { recommendation, comments }) => {
      await request(`/reviews/${submissionId}/recommendation`, { method: "POST", body: { recommendation, comments } });
      await refresh.content();
    },
    decide: async (submissionId, { decision, note, checkerId, submittedAt }) => {
      await request(`/reviews/${submissionId}/decision`, { method: "POST", body: { decision, note, checkerId, submittedAt: submittedAt ?? undefined } });
      await refresh.content();
      await refresh.checkers();
      await httpCatalog.load();
    },
  },
  profiles: {
    key: (id) => cacheKey("profile", id),
    get: (id) => readKey(cacheKey("profile", id), NO_PROFILE),
    async update(id, input) {
      const saved = await request("/profile", { method: "PUT", body: { name: input.name, headline: input.headline, bio: input.bio } });
      putCache(cacheKey("profile", id), saved);
      const session = readKey(SESSION_KEY, null);
      if (session?.user.id === id) putCache(SESSION_KEY, { ...session, user: { ...session.user, name: saved.name } });
      await refresh.activity(id);
    },
    async setPicture(id, _file, dataUrl) {
      putCache(cacheKey("profile", id), { ...httpApi.profiles.get(id), ...(await request("/profile/picture", { method: "PUT", body: { dataUrl } })) });
      await refresh.activity(id);
    },
    async removePicture(id) {
      putCache(cacheKey("profile", id), { ...httpApi.profiles.get(id), ...(await request("/profile/picture", { method: "DELETE" })) });
      await refresh.activity(id);
    },
    /** Owner-side preview of what others see (M2-FE-6). Other users' profiles are read with GET /profiles/:id when needed. */
    getPublic(viewerId, id) {
      const profile = httpApi.profiles.get(id);
      if (viewerId !== id && !httpApi.settings.get(id).privacy.profileVisible) throw new ApiError("FORBIDDEN", "This profile is private.");
      return { id, name: profile.name, headline: profile.headline, bio: profile.bio, picture: profile.picture, learning: null };
    },
  },
  settings: {
    key: (id) => cacheKey("settings", id),
    get: (id) => readKey(cacheKey("settings", id), DEFAULT_SETTINGS),
    async save(id, section, values) {
      putCache(cacheKey("settings", id), await request(`/settings/${section}`, { method: "PUT", body: values }));
      await refresh.activity(id);
    },
  },
  notifications: {
    key: (id) => cacheKey("notifications", id),
    list: (id) => readKey(cacheKey("notifications", id), EMPTY_LIST),
    push: () => {}, // the server creates notifications
    markRead: (id, notificationId) => request(`/notifications/${notificationId}/read`, { method: "POST" }).then(() => refresh.notifications(id)).catch(() => {}),
    markAllRead: (id) => request("/notifications/read-all", { method: "POST" }).then(() => refresh.notifications(id)).catch(() => {}),
  },
  activity: { key: (id) => cacheKey("activity", id), list: (id) => readKey(cacheKey("activity", id), EMPTY_LIST), record: () => {} },
};

export const httpApi = { ...mockApi, ...wired };
