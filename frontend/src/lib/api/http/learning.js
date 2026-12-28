import { readKey } from "@/lib/storage/localStore";
import { httpCatalog } from "./catalog";
import { cacheKey, putCache, refresh, request } from "./remote";

/**
 * Enrollment and progress (M5-FE-1…3) on the server. The signed-in user's enrollments are mirrored into the local cache
 * so screens can read them synchronously; every write goes to the API first and the cache is updated from its answer.
 * Paid courses cannot be enrolled here: purchase needs a payment provider, which is not configured (M10).
 */
const EMPTY_LEARNING = Object.freeze({ enrollments: {}, payments: [] });
const stateKey = (userId) => cacheKey("learning", userId);
const read = (userId) => readKey(stateKey(userId), EMPTY_LEARNING);
const patch = (userId, enrollment) => putCache(stateKey(userId), { ...read(userId), enrollments: { ...read(userId).enrollments, [enrollment.courseId]: enrollment } });

export const httpLearning = {
  /** False until the server's answer has arrived once, so a screen can tell "not loaded yet" from "no courses". */
  isLoaded: (userId) => readKey(stateKey(userId), null) !== null,
  getMyLearning: (userId) => (userId ? read(userId) : EMPTY_LEARNING),
  async enroll(userId, courseId) {
    patch(userId, await request("/learning/enroll", { method: "POST", body: { courseId } }));
    // The server also notified the user, recorded activity and raised the course's student count.
    await Promise.allSettled([refresh.notifications(userId), refresh.activity(userId), httpCatalog.ensureCourse(courseId)]);
  },
  async setLessonComplete(userId, courseId, lessonId, completed) {
    patch(userId, await request(`/learning/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`, { method: "PUT", body: { completed } }));
  },
  async setLastLesson(userId, courseId, lessonId) {
    patch(userId, await request(`/learning/${encodeURIComponent(courseId)}/last-lesson`, { method: "PUT", body: { lessonId } }));
  },
};
