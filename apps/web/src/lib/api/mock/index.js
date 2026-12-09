import { categories, courses, tutors } from "@/mocks/data/catalog";
import { demoUsers } from "@/mocks/data/users";
import { contentCheckers, submissions } from "@/mocks/data/review";
import { readKey, subscribe, writeKey } from "@/lib/storage/localStore";
import { SAMPLE_CUES, SUBTITLE_LANGUAGES } from "@/mocks/data/subtitles";
import { ApiError } from "../errors";
import { validateDecision, validateReview, validateSubmission, validateVideoFile } from "@/lib/validation";

/** Mock adapter: fixtures plus localStorage. Mirrors the shape of the HTTP adapter. */

const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
const USERS_KEY = "tutorial-com:mock-users";
const REVIEW_KEY = "tutorial-com:mock-review";
const CREATED_KEY = "tutorial-com:mock-created";
const learningKey = (userId) => `tutorial-com:learning:${userId}`;
const EMPTY_LEARNING = Object.freeze({ enrollments: {}, payments: [] });
const EMPTY_LIST = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});
const EMPTY_SUBMISSION = { checkerId: null, recommendation: null, checkerComments: null, reviewedAt: null, adminNote: null, decidedAt: null };

/* ───────────── Catalogue (M8, M5-FE-1) ───────────── */

const SORTS = {
  relevance: (a, b) => b.trendingScore - a.trendingScore,
  "most-viewed": (a, b) => b.views - a.views,
  newest: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
};

function matchesQuery(course, q) {
  if (!q) return true;
  const tutor = tutors.find((t) => t.id === course.tutorId);
  const haystack = [course.title, course.subtitle, tutor?.name, ...course.outcomes].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export const catalog = {
  listCategories: () => categories,
  getCategory: (id) => categories.find((c) => c.id === id) ?? null,
  getTutor: (id) => tutors.find((t) => t.id === id) ?? null,
  getCourse: (id) => courses.find((c) => c.id === id) ?? null,
  listCourseIds: () => courses.map((c) => c.id),
  /** Search and filter (M8-FE-1, M8-FE-4, M8-FE-6). */
  listCourses({ q = "", category = "", price = "", level = "", sort = "relevance" } = {}) {
    return courses
      .filter((c) => matchesQuery(c, q))
      .filter((c) => !category || c.categoryId === category)
      .filter((c) => !level || c.level === level)
      .filter((c) => (price === "free" ? c.priceMinor === 0 : price === "paid" ? c.priceMinor > 0 : true))
      .toSorted(SORTS[sort] ?? SORTS.relevance);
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
};

/* ───────────── Authentication (M1, demo only) ───────────── */

function allUsers() {
  return [...demoUsers, ...readKey(USERS_KEY, EMPTY_LIST)];
}

export const auth = {
  listDemoUsers: () => demoUsers,
  async login({ email }) {
    await wait();
    const user = allUsers().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    // Generic message so the response does not reveal which accounts exist (M1-FE-2).
    if (!user) throw new ApiError("INVALID_CREDENTIALS", "Invalid email or password.");
    return user;
  },
  async signup({ name, email }) {
    await wait();
    const normalised = email.trim().toLowerCase();
    if (allUsers().some((u) => u.email.toLowerCase() === normalised)) {
      throw new ApiError("EMAIL_TAKEN", "An account with this email already exists.");
    }
    // New accounts are Students; the Tutor role is granted separately (working assumption D4).
    const user = { id: `u-${normalised.replace(/[^a-z0-9]/g, "-")}`, name: name.trim(), email: normalised, roles: ["student"] };
    writeKey(USERS_KEY, [...readKey(USERS_KEY, EMPTY_LIST), user]);
    return user;
  },
  async logout() {
    await wait(100);
  },
};

/* ───────────── Learning: enrolment and progress (M5) ───────────── */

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
  /** Snapshot of a user's enrolments and payments (stable reference until it changes). */
  getMyLearning(userId) {
    return userId ? readLearning(userId) : EMPTY_LEARNING;
  },
  /** Free-course enrolment (M5-FE-1). Paid courses enrol through payments.checkout. */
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
}

/* ───────────── Payments (M10-FE-1, sandbox only) ───────────── */

export const payments = {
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
  async upload(file) {
    await wait(400);
    const errors = validateVideoFile(file);
    if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", errors.file, errors);
    return { uploadId: `mock-${Date.now().toString(36)}`, name: file.name, sizeBytes: file.size, mimeType: file.type, storage: "mock" };
  },
};

export const review = {
  listCheckers: () => contentCheckers,
  /** Fixtures + tutor-created submissions + local changes; stable reference until something changes. */
  listSubmissions() {
    const overrides = readKey(REVIEW_KEY, EMPTY_OBJECT);
    const created = readKey(CREATED_KEY, EMPTY_LIST);
    if (overrides !== merged.overrides || created !== merged.created) {
      const all = [...created, ...submissions];
      merged = { overrides, created, list: all.map((s) => (overrides[s.id] ? { ...s, ...overrides[s.id] } : s)) };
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
    if (existing && (existing.tutorId !== tutorId || existing.status !== "Draft")) {
      throw new ApiError("FORBIDDEN", "Only your own drafts can be edited.");
    }
    if (!input.title?.trim()) throw new ApiError("VALIDATION_ERROR", "Give the content a title before saving.", { title: "Enter a title." });
    if (submit) {
      const errors = validateSubmission(input);
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields before submitting.", errors);
    }
    const record = {
      ...EMPTY_SUBMISSION,
      ...existing,
      ...input,
      id: existing?.id ?? `sub-${Date.now().toString(36)}`,
      tutorId,
      title: input.title.trim(),
      status: submit ? "Submitted" : "Draft",
      submittedAt: submit ? new Date().toISOString() : null,
      durationSec: input.type === "Course" ? 0 : (input.file ? 600 : 0),
    };
    const created = readKey(CREATED_KEY, EMPTY_LIST);
    writeKey(CREATED_KEY, [record, ...created.filter((s) => s.id !== record.id)]);
    return record;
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
    patchSubmission(submissionId, { status: "WithChecker", checkerId });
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
  },
  /**
   * Admin decision after the checker's recommendation (M3-FE-5, working assumption D3):
   * "Publish" only after an Approve recommendation; "Return" sends it back to the tutor
   * with a note; "Reassign" sends it to another checker for a fresh review.
   */
  async decide(submissionId, input) {
    await wait();
    const current = requireSubmission(submissionId);
    if (current.status !== "AwaitingAdmin") throw new ApiError("INVALID_STATE", "This submission has no review recommendation to act on.");
    const errors = validateDecision(input, current, contentCheckers);
    if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", Object.values(errors)[0], errors);
    const decidedAt = new Date().toISOString();
    if (input.decision === "Publish") patchSubmission(submissionId, { status: "Published", adminNote: input.note?.trim() || null, decidedAt });
    if (input.decision === "Return") patchSubmission(submissionId, { status: "Rejected", adminNote: input.note.trim(), decidedAt });
    if (input.decision === "Reassign") {
      patchSubmission(submissionId, { status: "WithChecker", checkerId: input.checkerId, recommendation: null, checkerComments: null, reviewedAt: null });
    }
  },
};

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

/** Mock AskTutor. Replies are canned and say so; no AI service is connected (M6, Phase 5). */
export const askTutor = {
  mock: true,
  getHistory: (userId, lessonId) => readKey(chatKey(userId, lessonId), EMPTY_LIST),
  async ask(userId, lesson, { question, phrase }) {
    await wait(600);
    const text = question?.trim() ?? "";
    if (!text) throw new ApiError("VALIDATION_ERROR", "Type a question first.");
    if (text.length > ASK_MAX_LENGTH) throw new ApiError("VALIDATION_ERROR", `Keep your question under ${ASK_MAX_LENGTH} characters.`);
    const now = Date.now();
    const answer = phrase
      ? `Sample reply: a real answer would explain “${phrase}” using the context of “${lesson.title}”. AskTutor is not connected to an AI service yet.`
      : `Sample reply: a real answer to your question about “${lesson.title}” will appear here once AskTutor is connected to an AI service.`;
    const history = askTutor.getHistory(userId, lesson.id);
    writeKey(chatKey(userId, lesson.id), [
      ...history,
      { id: `m-${now}-q`, role: "user", text, phrase: phrase ?? null },
      { id: `m-${now}-a`, role: "assistant", text: answer, rating: null },
    ]);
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
export const mockApi = { catalog, auth, learning, payments, review, uploads, subtitles, preferences, askTutor, subscribe };
