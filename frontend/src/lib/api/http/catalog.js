import { categories } from "@/mocks/data/catalog";
import { ApiError } from "../errors";
import { searchText } from "@/lib/search";
import { request } from "./remote";

/**
 * Public catalog (M8, M5-FE-1) read from backend/api: published courses and videos only. It is public data, so it lives
 * in memory rather than in the per-user localStorage mirror. Components subscribe with useCatalog(); nothing here falls
 * back to sample data: a failed load is reported as an error, and an empty catalog stays empty.
 */
const LIST_LIMIT = 100;
const EMPTY = Object.freeze({ ready: false, error: null, courses: [], total: 0, videos: [], details: {}, states: {} });

/**
 * The lists are also kept in this browser for the next visit. The free-plan API can take a minute to wake, so a returning
 * visitor sees the last published courses at once while the fresh lists load. Public data only; a week-old copy is dropped.
 */
const SAVED_KEY = "tutorial-com:catalog";
const SAVED_MAX_AGE = 7 * 24 * 3600_000;
function savedLists() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(SAVED_KEY) ?? "null");
    if (!saved || Date.now() - saved.savedAt > SAVED_MAX_AGE || !Array.isArray(saved.courses) || !Array.isArray(saved.videos)) return null;
    return { ready: true, courses: saved.courses, videos: saved.videos, total: saved.total ?? saved.courses.length };
  } catch {
    return null;
  }
}
function saveLists({ courses, videos, total }) {
  try {
    window.localStorage.setItem(SAVED_KEY, JSON.stringify({ savedAt: Date.now(), courses, videos, total }));
  } catch {
    // storage full or blocked: the catalog still works, it just is not kept for the next visit
  }
}

let snapshot = typeof window === "undefined" ? EMPTY : { ...EMPTY, ...savedLists() };
const listeners = new Set();
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function update(patch) {
  const changed = Object.keys(patch).some((k) => !sameJson(snapshot[k], patch[k]));
  if (!changed) return;
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((listener) => listener());
}

/** The shape the screens already use. Fields the platform does not record are left out, never invented. */
const toCourse = (raw) => ({ outcomes: [], sections: [], ...raw });

const tutorFrom = (id) => {
  const holder = [...snapshot.courses, ...snapshot.videos, ...Object.values(snapshot.details)].find((x) => x.tutorId === id);
  return holder?.tutor ?? null;
};

export function toQuery({ q = "", category = "", price = "", level = "", sort = "relevance", uploaded = "", duration = "", tutor = "", limit = 24, page = 1 } = {}) {
  const params = new URLSearchParams();
  const set = (k, v) => v && params.set(k, v);
  set("q", searchText(q));
  set("tutor", tutor);
  set("category", category);
  set("price", price);
  set("level", level);
  set("uploaded", uploaded);
  set("duration", duration);
  if (sort && sort !== "relevance") params.set("sort", sort);
  params.set("limit", String(limit));
  params.set("page", String(page));
  return params.toString();
}

const byNewest = (a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt));

export const httpCatalog = {
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => snapshot,
  getServerSnapshot: () => EMPTY,
  isAsync: true,

  /** Loads the lists the home page, shells and dashboards read synchronously. Safe to call repeatedly. */
  async load() {
    try {
      const [courses, videos] = await Promise.all([
        request(`/catalog/courses?${toQuery({ limit: LIST_LIMIT })}`, { withMeta: true }),
        request(`/catalog/videos?${toQuery({ limit: LIST_LIMIT })}`, { withMeta: true }),
      ]);
      const lists = { courses: courses.data.items.map(toCourse), total: courses.meta?.total ?? courses.data.items.length, videos: videos.data.items };
      update({ ready: true, error: null, ...lists });
      saveLists(lists);
    } catch (error) {
      update({ error: error instanceof ApiError ? error.message : "The catalog could not be loaded." });
    }
  },
  /** Fetches one course with its curriculum. A 404 means it is not published (or was removed). */
  async ensureCourse(id) {
    try {
      const detail = toCourse(await request(`/catalog/courses/${encodeURIComponent(id)}`));
      update({ details: { ...snapshot.details, [id]: detail }, states: { ...snapshot.states, [id]: "ready" } });
    } catch (error) {
      const missing = error instanceof ApiError && (error.code === "NOT_FOUND" || error.code === "HTTP_404");
      update({ states: { ...snapshot.states, [id]: missing ? "missing" : "error" } });
    }
  },
  courseState: (id) => snapshot.states[id] ?? (snapshot.details[id] ? "ready" : "loading"),

  /** Server-side search (M8-FE-1, M8-FE-4, M8-FE-6). */
  async searchCourses(filters) {
    const { data, meta } = await request(`/catalog/courses?${toQuery(filters)}`, { withMeta: true });
    return { items: data.items.map(toCourse), total: meta?.total ?? data.items.length, correctedTo: meta?.correctedTo ?? null };
  },
  async searchVideos(filters) {
    const { data, meta } = await request(`/catalog/videos?${toQuery({ ...filters, price: "", level: "" })}`, { withMeta: true });
    return { items: data.items, total: meta?.total ?? data.items.length, correctedTo: meta?.correctedTo ?? null };
  },

  listCategories: () => categories,
  getCategory: (id) => categories.find((c) => c.id === id) ?? null,
  getTutor: tutorFrom,
  getCourse: (id) => snapshot.details[id] ?? snapshot.courses.find((c) => c.id === id) ?? null,
  getVideo: (id) => snapshot.videos.find((v) => v.id === id) ?? null,
  listCourseIds: () => snapshot.courses.map((c) => c.id),
  count: () => snapshot.total,
  listVideos: () => snapshot.videos,
  /** The list arrives in the API's trending order, newest first among equals (M8-FE-3). */
  listTrending: (limit = 4) => snapshot.courses.slice(0, limit),
  /** M8-FE-2: newest first until personal signals exist. */
  listRecommended: (limit = 4) => snapshot.courses.toSorted(byNewest).slice(0, limit),
  listRelated(courseId, limit = 4) {
    const course = httpCatalog.getCourse(courseId);
    if (!course) return [];
    return snapshot.courses
      .filter((c) => c.id !== courseId)
      .toSorted((a, b) => Number(b.categoryId === course.categoryId) - Number(a.categoryId === course.categoryId) || Number(b.level === course.level) - Number(a.level === course.level))
      .slice(0, limit);
  },
  listByTutor: (tutorId) => snapshot.courses.filter((c) => c.tutorId === tutorId),
  /** Build time knows no tutors with the real API: the profile route renders each id on demand. */
  listTutorIds: () => [...new Set(snapshot.courses.map((c) => c.tutorId))],

  /** Tutor search (G11, M8-FE-1). */
  async searchTutors(q = "") {
    const { items } = await request(`/catalog/tutors?q=${encodeURIComponent(searchText(q))}`);
    return items;
  },
  /** A Tutor's public profile (G11), or null when there is no such Tutor. */
  async getTutorProfile(tutorId) {
    try {
      return await request(`/catalog/tutors/${encodeURIComponent(tutorId)}`);
    } catch (error) {
      if (error instanceof ApiError && (error.code === "NOT_FOUND" || error.code === "HTTP_404")) return null;
      throw error;
    }
  },
  async listTutorContent(tutorId) {
    const [courses, videos] = await Promise.all([
      request(`/catalog/courses?${toQuery({ tutor: tutorId, sort: "newest", limit: LIST_LIMIT })}`),
      request(`/catalog/videos?${toQuery({ tutor: tutorId, sort: "newest", limit: LIST_LIMIT })}`),
    ]);
    return { courses: courses.items.map(toCourse), videos: videos.items };
  },
  /** Search-box suggestions (M8-FE-1). */
  async suggest(q = "") {
    if (!q.trim()) return [];
    const { items } = await request(`/catalog/suggest?q=${encodeURIComponent(searchText(q))}`);
    return items;
  },
};
