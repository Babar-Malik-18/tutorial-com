// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Enrollment, progress and engagement over a fake fetch (M5-FE-1…3, M4-FE-2…4): the server answers, the cache mirrors it. */
const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const okBody = (data) => json(200, { success: true, data });
let calls;
function route(handlers) {
  calls = [];
  vi.stubGlobal("fetch", (url, init = {}) => {
    const path = String(url).replace(/^.*\/api\/v1/, "");
    const call = { method: init.method ?? "GET", path, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    const key = Object.keys(handlers).find((k) => `${call.method} ${path}`.startsWith(k));
    return key ? handlers[key](call) : json(404, { success: false, error: { code: "NOT_FOUND", message: "no" } });
  });
}
const enrollment = (over = {}) => ({ courseId: "c1", enrolledAt: "2026-01-01T00:00:00.000Z", completedLessonIds: [], lastLessonId: null, ...over });
const user = { id: "u1", name: "Ann", roles: ["student"] };

let learning;
let engage;
beforeEach(async () => {
  vi.resetModules();
  window.localStorage.clear();
  ({ httpLearning: learning } = await import("@/lib/api/http/learning"));
  ({ httpEngage: engage } = await import("@/lib/api/http/engage"));
});
afterEach(() => vi.unstubAllGlobals());

describe("http learning", () => {
  it("is empty before anything is loaded, and has no sample enrollments", () => {
    expect(learning.getMyLearning("u1")).toEqual({ enrollments: {}, payments: [] });
    expect(learning.getMyLearning(undefined)).toEqual({ enrollments: {}, payments: [] });
  });

  it("enrolls through the API and mirrors the server's answer", async () => {
    route({ "POST /learning/enroll": () => json(201, { success: true, data: enrollment() }), "GET /notifications": () => okBody({ items: [] }), "GET /activity": () => okBody({ items: [] }), "GET /catalog/courses/c1": () => okBody({ id: "c1", title: "C", sections: [] }) });
    await learning.enroll("u1", "c1");
    expect(calls[0]).toMatchObject({ method: "POST", path: "/learning/enroll", body: { courseId: "c1" } });
    expect(learning.getMyLearning("u1").enrollments.c1.completedLessonIds).toEqual([]);
  });

  it("surfaces the server's refusal for a paid course and stores nothing", async () => {
    route({ "POST /learning/enroll": () => json(402, { success: false, error: { code: "PAYMENT_REQUIRED", message: "This course requires purchase." } }) });
    await expect(learning.enroll("u1", "c1")).rejects.toMatchObject({ code: "PAYMENT_REQUIRED" });
    expect(learning.getMyLearning("u1").enrollments).toEqual({});
  });

  it("saves lesson progress on the server and reports NOT_ENROLLED", async () => {
    route({ "PUT /learning/c1/lessons/l1": (c) => okBody(enrollment({ completedLessonIds: c.body.completed ? ["l1"] : [], lastLessonId: "l1" })) });
    await learning.setLessonComplete("u1", "c1", "l1", true);
    expect(learning.getMyLearning("u1").enrollments.c1).toMatchObject({ completedLessonIds: ["l1"], lastLessonId: "l1" });
    await learning.setLessonComplete("u1", "c1", "l1", false);
    expect(learning.getMyLearning("u1").enrollments.c1.completedLessonIds).toEqual([]);
    route({ "PUT /learning/c2/lessons/l9": () => json(409, { success: false, error: { code: "NOT_ENROLLED", message: "You are not enrolled in this course." } }) });
    await expect(learning.setLessonComplete("u1", "c2", "l9", true)).rejects.toMatchObject({ code: "NOT_ENROLLED" });
  });
});

describe("http engagement", () => {
  it("records history on the server and keeps one row per lesson, most recent first", async () => {
    route({ "POST /engage/history": () => okBody({ counted: true }) });
    await engage.history.record("u1", { courseId: "c1", lessonId: "l1", lessonTitle: "One", courseTitle: "C" });
    await engage.history.record("u1", { courseId: "c1", lessonId: "l2", lessonTitle: "Two", courseTitle: "C" });
    await engage.history.record("u1", { courseId: "c1", lessonId: "l1", lessonTitle: "One", courseTitle: "C" });
    expect(engage.history.list("u1").map((h) => h.lessonId)).toEqual(["l1", "l2"]);
    expect(calls[0].body).toEqual({ courseId: "c1", lessonId: "l1" }); // titles are never sent: the server reads them from the content
  });

  it("never lets a history failure interrupt playback", async () => {
    route({ "POST /engage/history": () => json(500, { success: false, error: { code: "SERVER_ERROR", message: "boom" } }) });
    await expect(engage.history.record("u1", { courseId: "c1", lessonId: "l1" })).resolves.toBeUndefined();
    expect(engage.history.list("u1")).toEqual([]);
  });

  it("likes and unlikes through the API and shows the server's count", async () => {
    route({ "PUT /engage/likes/l1": (c) => okBody({ liked: c.body.liked, likeCount: c.body.liked ? 3 : 2 }) });
    await engage.likes.toggle(user, "l1");
    expect(engage.likes.isLiked("u1", "l1")).toBe(true);
    expect(engage.likes.count("l1")).toBe(3);
    await engage.likes.toggle(user, "l1");
    expect(engage.likes.isLiked("u1", "l1")).toBe(false);
    expect(engage.likes.count("l1")).toBe(2);
  });

  it("loads a lesson's comments and like state, then adds and removes a comment", async () => {
    route({
      "GET /engage/lessons/l1": () => okBody({ likeCount: 5, liked: true, comments: [{ id: "k1", userId: "u2", name: "Bob", text: "Nice", at: "2026-01-01T00:00:00.000Z" }] }),
      "POST /engage/lessons/l1/comments": (c) => json(201, { success: true, data: { id: "k2", userId: "u1", name: "Ann", text: c.body.text, at: "2026-01-02T00:00:00.000Z" } }),
      "DELETE /engage/comments/k1": () => okBody(null),
    });
    await engage.loadLesson(user, "l1");
    expect(engage.likes.count("l1")).toBe(5);
    expect(engage.likes.isLiked("u1", "l1")).toBe(true);
    expect(engage.comments.list("l1").map((c) => c.id)).toEqual(["k1"]);
    await engage.comments.add(user, "l1", "Thanks");
    expect(engage.comments.list("l1").map((c) => c.id)).toEqual(["k2", "k1"]);
    await engage.comments.remove(user, "l1", "k1");
    expect(engage.comments.list("l1").map((c) => c.id)).toEqual(["k2"]);
  });

  it("rejects a comment from a signed-out visitor before any request", async () => {
    route({});
    await expect(engage.comments.add(null, "l1", "hi")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(calls).toEqual([]);
  });

  it("creates playlists and saves and removes items from the server's answers", async () => {
    const list = (items = []) => ({ id: "p1", name: "Python basics", items });
    route({
      "POST /engage/playlists/p1/items": () => json(201, { success: true, data: list([{ courseId: "c1", lessonId: "l1", lessonTitle: "One", courseTitle: "C", addedAt: "2026-01-01T00:00:00.000Z" }]) }),
      "DELETE /engage/playlists/p1/items/l1": () => okBody(list()),
      "POST /engage/playlists": () => json(201, { success: true, data: list() }),
    });
    expect(engage.playlists.list("u1").map((p) => p.name)).toEqual(["Watch later"]); // shown before the server answers
    await engage.playlists.create(user, "Python basics");
    await engage.playlists.addItem(user, "p1", { courseId: "c1", lessonId: "l1" });
    expect(engage.playlists.list("u1").find((p) => p.id === "p1").items).toHaveLength(1);
    await engage.playlists.removeItem(user, "p1", "l1");
    expect(engage.playlists.list("u1").find((p) => p.id === "p1").items).toEqual([]);
  });
});
