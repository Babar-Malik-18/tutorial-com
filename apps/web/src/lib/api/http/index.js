import { ApiError } from "../errors";

/**
 * HTTP adapter (Phase 5). It has the same interface as the mock adapter.
 * Paths use the /api/v1 prefix. They are finalised against SRS Tables 5.2–5.7
 * (API-01…48) in the Phase 4 OpenAPI contract. The synchronous catalogue reads
 * and the snapshot reads used by the client hooks are wired up together with the backend in Phase 5.
 */
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

async function request(path, { method = "GET", body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.success === false) {
    throw new ApiError(payload.error?.code ?? `HTTP_${res.status}`, payload.error?.message ?? "Request failed.");
  }
  return payload.data;
}

const notYet = (name) => () => {
  throw new ApiError("NOT_IMPLEMENTED", `${name} is connected to the API in Phase 5.`);
};

export const httpApi = {
  /** Change notifications; Phase 5 replaces this with request revalidation. */
  subscribe: () => () => {},
  catalog: {
    listCategories: notYet("catalog.listCategories"),
    getCategory: notYet("catalog.getCategory"),
    getTutor: notYet("catalog.getTutor"),
    getCourse: notYet("catalog.getCourse"),
    listCourseIds: notYet("catalog.listCourseIds"),
    listCourses: notYet("catalog.listCourses"),
    listTrending: notYet("catalog.listTrending"),
    listRecommended: notYet("catalog.listRecommended"),
    listRelated: notYet("catalog.listRelated"),
    listByTutor: notYet("catalog.listByTutor"),
  },
  auth: {
    listDemoUsers: () => [],
    login: (credentials) => request("/auth/login", { method: "POST", body: credentials }),
    signup: (data) => request("/auth/register", { method: "POST", body: data }),
    logout: () => request("/auth/logout", { method: "POST" }),
    findUser: notYet("auth.findUser"),
    usersKey: "users",
    grantsKey: "grants",
    outboxKey: "outbox",
    listDevMessages: () => [],
    verifyEmail: (email, code) => request("/auth/verify-email", { method: "POST", body: { email, code } }),
    resendVerification: (email) => request("/auth/verify-email/resend", { method: "POST", body: { email } }),
    requestPasswordReset: (email) => request("/auth/forgot-password", { method: "POST", body: { email } }),
    checkResetToken: (token) => request("/auth/reset-password/check", { method: "POST", body: { token } }),
    resetPassword: (token, password) => request("/auth/reset-password", { method: "POST", body: { token, password } }),
  },
  tutorApplications: {
    key: "tutor-apps",
    listAll: notYet("tutorApplications.listAll"),
    getMine: notYet("tutorApplications.getMine"),
    submit: (_user, input) => request("/tutor-applications", { method: "POST", body: input }),
    decide: (id, { decision, note }) => request(`/tutor-applications/${id}/decision`, { method: "POST", body: { decision, note } }),
  },
  learning: {
    getMyLearning: notYet("learning.getMyLearning"),
    enroll: (_userId, courseId) => request(`/courses/${courseId}/enrollments`, { method: "POST" }),
    setLessonComplete: (_userId, courseId, lessonId, completed) =>
      request(`/courses/${courseId}/progress`, { method: "PUT", body: { lessonId, completed } }),
    setLastLesson: (_userId, courseId, lessonId) =>
      request(`/courses/${courseId}/progress/last-lesson`, { method: "PUT", body: { lessonId } }),
  },
  payments: {
    checkout: ({ courseId }) => request("/payments/checkout", { method: "POST", body: { courseId } }),
    listAll: notYet("payments.listAll"),
    listForTutor: notYet("payments.listForTutor"),
  },
  withdrawals: {
    key: "withdrawals",
    listMine: notYet("withdrawals.listMine"),
    listAll: notYet("withdrawals.listAll"),
    request: (_user, input) => request("/withdrawals", { method: "POST", body: input }),
    decide: (_actor, id, { decision, note }) => request(`/withdrawals/${id}/decision`, { method: "POST", body: { decision, note } }),
  },
  users: { list: notYet("users.list") },
  engage: {
    history: { key: (id) => `history:${id}`, list: notYet("engage.history.list"), record: () => {} },
    likes: { key: (id) => `likes:${id}`, isLiked: notYet("engage.likes.isLiked"), count: notYet("engage.likes.count"), toggle: (_user, lessonId) => request(`/lessons/${lessonId}/like`, { method: "PUT" }) },
    comments: {
      key: (lessonId) => `comments:${lessonId}`,
      list: notYet("engage.comments.list"),
      add: (_user, lessonId, text) => request(`/lessons/${lessonId}/comments`, { method: "POST", body: { text } }),
      remove: (_user, lessonId, commentId) => request(`/lessons/${lessonId}/comments/${commentId}`, { method: "DELETE" }),
    },
    playlists: {
      key: (id) => `playlists:${id}`,
      list: notYet("engage.playlists.list"),
      create: (_user, name) => request("/playlists", { method: "POST", body: { name } }),
      addItem: (_user, playlistId, item) => request(`/playlists/${playlistId}/items`, { method: "POST", body: item }),
      removeItem: (_user, playlistId, lessonId) => request(`/playlists/${playlistId}/items/${lessonId}`, { method: "DELETE" }),
    },
    notes: { sample: () => "" },
  },
  review: {
    listCheckers: notYet("review.listCheckers"),
    listSubmissions: notYet("review.listSubmissions"),
    forwardToChecker: (submissionId, checkerId) =>
      request(`/reviews/${submissionId}/assign`, { method: "POST", body: { checkerId } }),
    getSubmission: notYet("review.getSubmission"),
    saveSubmission: (_tutorId, input, { submit = false } = {}) =>
      request(input.id ? `/content/${input.id}` : "/content", { method: input.id ? "PUT" : "POST", body: { ...input, submit } }),
    deleteDraft: (_tutorId, id) => request(`/content/${id}`, { method: "DELETE" }),
    remove: (_actor, id, { reason } = {}) => request(`/content/${id}`, { method: "DELETE", body: { reason } }),
    submitRecommendation: (submissionId, _checkerId, { recommendation, comments }) =>
      request(`/reviews/${submissionId}/recommendation`, { method: "POST", body: { recommendation, comments } }),
    decide: (submissionId, { decision, note, checkerId }) =>
      request(`/reviews/${submissionId}/decision`, { method: "POST", body: { decision, note, checkerId } }),
  },
  uploads: { mock: false, upload: notYet("uploads.upload") },
  subtitles: { listLanguages: notYet("subtitles.listLanguages"), getTrack: notYet("subtitles.getTrack") },
  preferences: { languageKey: (userId) => `pref-language:${userId}`, setLanguage: notYet("preferences.setLanguage") },
  askTutor: {
    mock: false,
    getHistory: notYet("askTutor.getHistory"),
    ask: (_userId, lesson, { question, phrase }) => request("/ask-tutor/messages", { method: "POST", body: { lessonId: lesson.id, question, phrase } }),
    rate: (_userId, _lessonId, messageId, rating) => request(`/ask-tutor/messages/${messageId}/rating`, { method: "PUT", body: { rating } }),
    recommend: () => [],
    chatKey: (userId, lessonId) => `asktutor:${userId}:${lessonId}`,
  },
  profiles: {
    key: (id) => `profile:${id}`,
    get: notYet("profiles.get"),
    update: (_id, input) => request("/profile", { method: "PUT", body: input }),
    setPicture: notYet("profiles.setPicture"),
    removePicture: () => request("/profile/picture", { method: "DELETE" }),
    getPublic: notYet("profiles.getPublic"),
  },
  settings: {
    key: (id) => `settings:${id}`,
    get: notYet("settings.get"),
    save: (_id, section, values) => request(`/settings/${section}`, { method: "PUT", body: values }),
  },
  notifications: {
    key: (id) => `notifications:${id}`,
    list: notYet("notifications.list"),
    push: () => {},
    markRead: notYet("notifications.markRead"),
    markAllRead: notYet("notifications.markAllRead"),
  },
  activity: { key: (id) => `activity:${id}`, list: notYet("activity.list"), record: () => {} },
};
