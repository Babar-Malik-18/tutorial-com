import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The public catalog over a fake fetch (M8, M5-FE-1): real data only, explicit errors, no sample fallback. */
const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const course = (id, over = {}) => ({ id, title: `Course ${id}`, subtitle: "s", description: "d", categoryId: "python", level: "Beginner", tutorId: "t1", tutor: { id: "t1", name: "Alan Smith", headline: "h", bio: "b" }, priceMinor: 0, views: 0, enrolledCount: 0, trendingScore: 0, updatedAt: "2026-01-01T00:00:00.000Z", lessonCount: 1, durationSec: 0, status: "Published", ...over });
let calls;
function route(handlers) {
  calls = [];
  vi.stubGlobal("fetch", (url) => {
    const path = String(url).replace(/^.*\/api\/v1/, "");
    calls.push(path);
    const key = Object.keys(handlers).find((k) => path.startsWith(k));
    return key ? handlers[key](path) : json(404, { success: false, error: { code: "NOT_FOUND", message: "no" } });
  });
}
let catalog;
/** A fresh page load: new modules, same browser storage. Retries while a server wakes are instant here. */
async function freshPage() {
  vi.resetModules();
  ({ httpCatalog: catalog } = await import("@/lib/api/http/catalog"));
  (await import("@/lib/api/http/remote")).retryPolicy.delays = [];
}
beforeEach(freshPage);
afterEach(() => vi.unstubAllGlobals());

describe("catalog kept for the next visit (the free-plan API can take a minute to wake)", () => {
  const lists = (ids) => ({
    "/catalog/courses?": () => json(200, { success: true, data: { items: ids.map((id) => course(id)) }, meta: { total: ids.length } }),
    "/catalog/videos?": () => json(200, { success: true, data: { items: [] }, meta: { total: 0 } }),
  });

  it("shows the last loaded courses at once on the next visit, then replaces them with the API's answer", async () => {
    route(lists(["a", "b"]));
    await catalog.load();
    await freshPage(); // a new visit
    expect(catalog.getSnapshot()).toMatchObject({ ready: true, error: null });
    expect(catalog.listCourseIds()).toEqual(["a", "b"]);
    route(lists(["c"]));
    await catalog.load();
    expect(catalog.listCourseIds()).toEqual(["c"]);
  });

  it("ignores a damaged or week-old saved catalog", async () => {
    window.localStorage.setItem("tutorial-com:catalog", "{not json");
    await freshPage();
    expect(catalog.getSnapshot().ready).toBe(false);
    window.localStorage.setItem("tutorial-com:catalog", JSON.stringify({ savedAt: Date.now() - 8 * 24 * 3600_000, courses: [course("old")], videos: [], total: 1 }));
    await freshPage();
    expect(catalog.getSnapshot().ready).toBe(false);
  });

  it("keeps the saved courses on screen if the refresh fails", async () => {
    route(lists(["a"]));
    await catalog.load();
    await freshPage();
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await catalog.load();
    expect(catalog.listCourseIds()).toEqual(["a"]);
    expect(catalog.getSnapshot().ready).toBe(true);
  });
});

describe("http catalog", () => {
  it("starts empty: there are no sample courses before the API answers", () => {
    expect(catalog.getSnapshot()).toMatchObject({ ready: false, error: null });
    expect(catalog.listCourseIds()).toEqual([]);
    expect(catalog.listTrending()).toEqual([]);
    expect(catalog.getCourse("complete-python-masterclass")).toBeNull();
    expect(catalog.listCategories().map((c) => c.id)).toEqual(["python", "javascript", "java", "cpp", "csharp", "php"]);
  });

  it("loads published courses and videos, and reports the real total", async () => {
    route({
      "/catalog/courses?": () => json(200, { success: true, data: { items: [course("a"), course("b")] }, meta: { page: 1, limit: 100, total: 2, pages: 1 } }),
      "/catalog/videos?": () => json(200, { success: true, data: { items: [{ id: "v1", title: "Clip", tutorId: "t1", tutor: { id: "t1", name: "Alan Smith" } }] }, meta: { total: 1 } }),
    });
    await catalog.load();
    expect(catalog.getSnapshot().ready).toBe(true);
    expect(catalog.listCourseIds()).toEqual(["a", "b"]);
    expect(catalog.count()).toBe(2);
    expect(catalog.getVideo("v1").title).toBe("Clip");
    expect(catalog.getTutor("t1").name).toBe("Alan Smith");
    expect(catalog.getCourse("a")).toMatchObject({ outcomes: [], sections: [] }); // fields the platform does not record are empty, not invented
  });

  it("reports a failed load as an error and shows no courses", async () => {
    route({ "/catalog/": () => json(500, { success: false, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } }) });
    await catalog.load();
    expect(catalog.getSnapshot()).toMatchObject({ ready: false, error: "Something went wrong. Please try again." });
    expect(catalog.listCourseIds()).toEqual([]);
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    await catalog.load();
    expect(catalog.getSnapshot().error).toMatch(/starting up or can.t be reached/);
  });

  it("notifies subscribers only when the catalog actually changes", async () => {
    route({ "/catalog/courses?": () => json(200, { success: true, data: { items: [course("a")] }, meta: { total: 1 } }), "/catalog/videos?": () => json(200, { success: true, data: { items: [] }, meta: { total: 0 } }) });
    const listener = vi.fn();
    const stop = catalog.subscribe(listener);
    await catalog.load();
    await catalog.load();
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it("fetches one course with its curriculum, and distinguishes missing from failed", async () => {
    route({
      "/catalog/courses/good": () => json(200, { success: true, data: course("good", { sections: [{ id: "s-1", title: "Intro", lessons: [{ id: "l-1", title: "Hi", durationSec: 0, isFreePreview: false }] }] }) }),
      "/catalog/courses/gone": () => json(404, { success: false, error: { code: "NOT_FOUND", message: "That course could not be found." } }),
      "/catalog/courses/boom": () => json(500, { success: false, error: { code: "INTERNAL", message: "x" } }),
    });
    expect(catalog.courseState("good")).toBe("loading");
    await catalog.ensureCourse("good");
    await catalog.ensureCourse("gone");
    await catalog.ensureCourse("boom");
    expect(catalog.courseState("good")).toBe("ready");
    expect(catalog.getCourse("good").sections[0].lessons[0].id).toBe("l-1");
    expect(catalog.courseState("gone")).toBe("missing");
    expect(catalog.getCourse("gone")).toBeNull();
    expect(catalog.courseState("boom")).toBe("error");
  });

  it("searches on the server with only the filters that are set", async () => {
    route({ "/catalog/courses?": () => json(200, { success: true, data: { items: [course("a")] }, meta: { total: 7 } }), "/catalog/videos?": () => json(200, { success: true, data: { items: [] }, meta: { total: 0 } }) });
    const result = await catalog.searchCourses({ q: "  async  ", category: "javascript", price: "free", level: "", sort: "relevance", limit: 24 });
    expect(result).toMatchObject({ total: 7, items: [{ id: "a" }] });
    expect(calls[0]).toBe("/catalog/courses?q=async&category=javascript&price=free&limit=24&page=1");
    await catalog.searchCourses({ sort: "newest" });
    expect(calls[1]).toContain("sort=newest");
    await catalog.searchVideos({ q: "x", level: "Advanced", price: "paid" });
    expect(calls[2]).toBe("/catalog/videos?q=x&limit=24&page=1"); // videos have no level or price
    await catalog.searchVideos({ uploaded: "week", duration: "long" });
    expect(calls[3]).toBe("/catalog/videos?uploaded=week&duration=long&limit=24&page=1");
    await catalog.searchCourses({ q: "x".repeat(150) });
    expect(calls[4]).toBe(`/catalog/courses?q=${"x".repeat(100)}&limit=24&page=1`); // a long link still searches
  });

  it("keeps the API's trending order, ranks recommended by recency and finds related courses", async () => {
    route({
      "/catalog/courses?": () =>
        json(200, { success: true, data: { items: [course("hot", { updatedAt: "2026-01-01T00:00:00.000Z" }), course("new-js", { categoryId: "javascript", updatedAt: "2026-05-01T00:00:00.000Z" }), course("py2", { updatedAt: "2026-03-01T00:00:00.000Z" })] }, meta: { total: 3 } }),
      "/catalog/videos?": () => json(200, { success: true, data: { items: [] }, meta: { total: 0 } }),
    });
    await catalog.load();
    expect(catalog.listTrending(2).map((c) => c.id)).toEqual(["hot", "new-js"]);
    expect(catalog.listRecommended(3).map((c) => c.id)).toEqual(["new-js", "py2", "hot"]);
    expect(catalog.listRelated("hot", 2).map((c) => c.id)).toEqual(["py2", "new-js"]); // same language first
    expect(catalog.listByTutor("t1")).toHaveLength(3);
  });
});

describe("tutor profiles, tutor search and suggestions over http (G11, M8-FE-1)", () => {
  it("reads a profile, returns null for an unknown tutor, and filters content by tutor", async () => {
    route({
      "/catalog/tutors/t1": () => json(200, { success: true, data: { id: "t1", name: "Alan Smith", videoCount: 1, courseCount: 1, views: 9, students: 2 } }),
      "/catalog/courses?": () => json(200, { success: true, data: { items: [course("a")] } }),
      "/catalog/videos?": () => json(200, { success: true, data: { items: [{ id: "v1", title: "Clip", tutorId: "t1" }] } }),
    });
    expect(await catalog.getTutorProfile("t1")).toMatchObject({ name: "Alan Smith", views: 9 });
    expect(await catalog.getTutorProfile("nobody")).toBeNull();
    const content = await catalog.listTutorContent("t1");
    expect(content.courses.map((c) => c.id)).toEqual(["a"]);
    expect(content.videos.map((v) => v.id)).toEqual(["v1"]);
    expect(calls.filter((c) => c.startsWith("/catalog/courses?") || c.startsWith("/catalog/videos?")).every((c) => c.includes("tutor=t1"))).toBe(true);
  });

  it("searches tutors and asks for suggestions only when something is typed", async () => {
    route({
      "/catalog/tutors?": () => json(200, { success: true, data: { items: [{ id: "t1", name: "Alan Smith" }] } }),
      "/catalog/suggest?": () => json(200, { success: true, data: { items: [{ kind: "video", id: "v1", title: "Python lists" }] } }),
    });
    expect(await catalog.searchTutors("alan")).toHaveLength(1);
    expect(await catalog.suggest("  ")).toEqual([]);
    expect(await catalog.suggest("py")).toEqual([{ kind: "video", id: "v1", title: "Python lists" }]);
    expect(calls).toEqual(["/catalog/tutors?q=alan", "/catalog/suggest?q=py"]);
  });
});
