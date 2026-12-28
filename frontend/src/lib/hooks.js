"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { POLICY_KEY, PROVISIONAL_POLICY } from "@/lib/monetization";
import { readKey, subscribe as subscribeStorage, writeKey } from "@/lib/storage/localStore";

/**
 * Client-only React hooks over the service adapter. Kept out of lib/api so
 * Server Components can import the adapter without pulling in React hooks.
 */

const noopSubscribe = () => () => {};

/** True only after hydration on the client, for client-only checks like guards. */
export function useIsClient() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/** Reactive value of a localStorage key (fallback on the server). */
export function useStoredValue(key, fallback) {
  return useSyncExternalStore(
    subscribeStorage,
    () => readKey(key, fallback),
    () => fallback,
  );
}

export const PLAYER_PREFS_KEY = "tutorial-com:player-prefs";
const DEFAULT_PLAYER_PREFS = Object.freeze({ captionSize: "m", secondLanguage: "off", theater: false, volume: 1, muted: false, rate: 1, autoplay: true, loop: false });

/** Video player settings kept on this device: caption size, second subtitle language, theatre mode, volume and speed. */
export function usePlayerPrefs() {
  const stored = useStoredValue(PLAYER_PREFS_KEY, DEFAULT_PLAYER_PREFS);
  const prefs = useMemo(() => ({ ...DEFAULT_PLAYER_PREFS, ...stored }), [stored]);
  const update = (patch) => writeKey(PLAYER_PREFS_KEY, { ...prefs, ...patch });
  return [prefs, update];
}

const EMPTY_LEARNING = Object.freeze({ enrollments: {}, payments: [] });

/** The signed-in user's enrollments and payments (M5). */
export function useMyLearning(userId) {
  return useSyncExternalStore(
    api.subscribe,
    () => api.learning.getMyLearning(userId),
    () => EMPTY_LEARNING,
  );
}

const NO_SUBMISSIONS = Object.freeze([]);

/** Content submissions in the review workflow (M3). */
export function useSubmissions() {
  return useSyncExternalStore(
    api.subscribe,
    () => api.review.listSubmissions(),
    () => NO_SUBMISSIONS,
  );
}

/** The monetization policy in force (provisional values unless the Admin edited them, K12). */
export const usePolicy = () => useStoredValue(POLICY_KEY, PROVISIONAL_POLICY);

const NONE = Object.freeze([]);
const useApiList = (read) => useSyncExternalStore(api.subscribe, read, () => NONE);

/** Finance reads (M10). Each read is role-checked in the adapter, so other roles get an empty list. */
export const useMyWithdrawals = (tutorId) => useApiList(() => api.withdrawals.listMine(tutorId));
export const useAllWithdrawals = (actor) => useApiList(() => api.withdrawals.listAll(actor));
export const useTutorPayments = (tutorId) => useApiList(() => api.payments.listForTutor(tutorId));
export const useAllPayments = (actor) => useApiList(() => api.payments.listAll(actor));
export const useAllUsers = (actor) => useApiList(() => api.users.list(actor));

/**
 * The public catalog (M8). Call it in any client component that reads api.catalog, so it re-renders when the
 * catalog loads or changes. Returns { ready, error }; in mock mode the fixture catalog is always ready.
 */
export const useCatalog = () => useSyncExternalStore(api.catalog.subscribe, api.catalog.getSnapshot, api.catalog.getServerSnapshot);

/** One course with its curriculum. status: "loading" | "ready" | "missing" | "error". */
export function useCourse(courseId) {
  const catalog = useCatalog();
  useEffect(() => {
    api.catalog.ensureCourse(courseId);
  }, [courseId]);
  const state = api.catalog.courseState(courseId);
  // With the real API, the list holds course summaries without a curriculum. Screens that need lessons (the enrollment panel,
  // the player, checkout) must wait for the detail, never run on the summary.
  const course = api.catalog.isAsync && state !== "ready" ? null : api.catalog.getCourse(courseId);
  // a course that is not in the loaded catalog cannot be "ready"
  return { course, status: state === "ready" && !course ? "loading" : state, error: catalog.error };
}

/**
 * The signed-in user's enrolled courses, each with its full curriculum (needed for progress and "resume"). With the real API
 * the details are fetched for every enrolled course; a course that is not published any more is left out.
 * Returns [{ enrollment, course }], most recently enrolled first.
 */
export function useEnrolledCourses(userId) {
  useCatalog();
  const { enrollments } = useMyLearning(userId);
  const ids = Object.keys(enrollments).toSorted().join(",");
  useEffect(() => {
    if (api.catalog.isAsync) ids.split(",").filter(Boolean).forEach((id) => api.catalog.ensureCourse(id));
  }, [ids]);
  return Object.values(enrollments)
    .toSorted((a, b) => b.enrolledAt.localeCompare(a.enrolledAt))
    .map((enrollment) => ({ enrollment, course: api.catalog.isAsync && api.catalog.courseState(enrollment.courseId) !== "ready" ? null : api.catalog.getCourse(enrollment.courseId) }))
    .filter((row) => row.course);
}

/** True while the enrolled courses are still on their way, so "you have no courses" is never shown too early. */
export function useEnrolledCoursesLoading(userId) {
  useCatalog();
  const { enrollments } = useMyLearning(userId);
  if (!api.catalog.isAsync) return false;
  return !api.learning.isLoaded(userId) || Object.keys(enrollments).some((id) => api.catalog.courseState(id) === "loading");
}

/** The id of the user's newest notification. As an effect dependency, it reloads a list that the notification is about. */
export const useNewestNotice = (userId) => useStoredValue(api.notifications.key(userId), NONE)[0]?.id ?? null;

const PAGE_SIZE = 24;
const VIDEO_PREVIEW = 12;
/**
 * Search results for the Explore page (M8-FE-1, M8-FE-4, M8-FE-6). With the real API the search runs on the server;
 * the fixture catalog answers synchronously. `more` loads the next courses, or the next videos when `type` is "video".
 * Returns { courses, videos, total, videoTotal, correctedTo, loading, error, more }.
 */
export function useCatalogSearch(filters, { type = "", fixtureVideos = NONE } = {}) {
  const asyncMode = api.catalog.isAsync;
  const published = useCatalog(); // the search runs again when something is published or removed
  const key = JSON.stringify([type, filters]);
  const [pages, setPages] = useState({ key, count: 1 });
  const count = pages.key === key ? pages.count : 1;
  const [result, setResult] = useState({ key: null, courses: NONE, videos: NONE, total: 0, videoTotal: 0, correctedTo: null, error: null });

  useEffect(() => {
    if (!asyncMode) return undefined;
    let current = true;
    const limit = Math.min(100, PAGE_SIZE * count);
    Promise.all([api.catalog.searchCourses({ ...filters, limit }), api.catalog.searchVideos({ ...filters, limit: type === "video" ? limit : VIDEO_PREVIEW })])
      .then(([courses, videos]) => current && setResult({ key: `${key}|${count}`, courses: courses.items, videos: videos.items, total: courses.total, videoTotal: videos.total, correctedTo: courses.correctedTo ?? videos.correctedTo ?? null, error: null }))
      .catch((error) => current && setResult({ key: `${key}|${count}`, courses: NONE, videos: NONE, total: 0, videoTotal: 0, correctedTo: null, error: error.message ?? "The search could not be completed." }));
    return () => {
      current = false;
    };
  }, [asyncMode, key, count, published.courses, published.videos]); // eslint-disable-line react-hooks/exhaustive-deps

  const sync = useMemo(() => {
    if (asyncMode) return null;
    const { courses, videos, correctedTo } = api.catalog.searchFixtures(filters, fixtureVideos);
    return { courses, videos: type === "video" ? videos : videos.slice(0, VIDEO_PREVIEW), total: courses.length, videoTotal: videos.length, correctedTo };
  }, [asyncMode, key, fixtureVideos]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!asyncMode) return { ...sync, loading: false, error: null, more: null };
  const settled = result.key === `${key}|${count}`;
  const [shown, available] = type === "video" ? [result.videos.length, result.videoTotal] : [result.courses.length, result.total];
  return {
    courses: result.courses,
    videos: result.videos,
    total: result.total,
    videoTotal: result.videoTotal,
    correctedTo: result.correctedTo,
    loading: !settled,
    error: settled ? result.error : null,
    more: settled && shown < available && count * PAGE_SIZE < 100 ? () => setPages({ key, count: count + 1 }) : null,
  };
}

/**
 * An async value for `key` (null = nothing to load): { value, loading, error }. State changes only after the promise
 * settles, and an answer for an older key is ignored.
 */
function useKeyedAsync(key, load) {
  const [state, setState] = useState({ key: null, value: undefined, error: null });
  useEffect(() => {
    if (key == null) return undefined;
    let current = true;
    Promise.resolve()
      .then(load)
      .then(
        (value) => current && setState({ key, value, error: null }),
        (error) => current && setState({ key, value: undefined, error: error?.message ?? "Something went wrong." }),
      );
    return () => {
      current = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const settled = state.key === key;
  return { value: settled ? state.value : undefined, latest: state.value, loading: key != null && !settled, error: settled ? state.error : null };
}

/** A Tutor's public profile and published content (G11). `profile` is null when there is no such Tutor. */
export function useTutorProfile(tutorId) {
  const profile = useKeyedAsync(tutorId ? `profile:${tutorId}` : null, () => api.catalog.getTutorProfile(tutorId));
  const content = useKeyedAsync(tutorId ? `content:${tutorId}` : null, () => api.catalog.listTutorContent(tutorId));
  return {
    profile: profile.value,
    courses: content.value?.courses ?? NONE,
    videos: content.value?.videos ?? NONE,
    loading: profile.loading || content.loading,
    error: profile.error ?? content.error,
  };
}

/** Tutors whose name or headline matches the search (G11, M8-FE-1); nothing is loaded for an empty search. */
export function useTutorSearch(q) {
  const query = q.trim();
  const found = useKeyedAsync(query ? `tutors:${query}` : null, () => api.catalog.searchTutors(query));
  return { tutors: found.value ?? NONE, loading: found.loading, error: found.error };
}

/** The typed value, once it has stopped changing for `delayMs`. */
export function useDebounced(value, delayMs = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/** Search-box suggestions for what is typed (M8-FE-1), at most one request per pause in typing. */
export function useSearchSuggestions(text) {
  const query = useDebounced(text.trim());
  const found = useKeyedAsync(query ? `suggest:${query}` : null, () => api.catalog.suggest(query));
  // Keep the previous suggestions on screen while the next ones load, so the list does not flicker as the visitor types.
  return text.trim() ? (found.value ?? found.latest ?? NONE) : NONE;
}
