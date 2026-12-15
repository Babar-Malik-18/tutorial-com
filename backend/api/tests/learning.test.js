import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Content, User } from "../src/models/index.js";
import { TEST_UPLOAD_DIR, fill } from "./helpers.js";

const PASSWORD = "Strong#Pass123";
let mongod;
let app;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR }), logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes())); // the unique indexes the routes rely on
});

const cookieValue = (res, name) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).find((c) => c.startsWith(`${name}=`))?.split("=")[1];
const makeUser = async (email, roles, extra = {}) => User.create({ name: extra.name ?? email.split("@")[0], email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles, ...extra });
async function signIn(email) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  const csrf = cookieValue(res, "csrf");
  const call = (method, path, body) => {
    const r = agent[method](`/api/v1${path}`).set("x-csrf-token", csrf);
    return body === undefined ? r : r.send(body);
  };
  return { get: (p) => agent.get(`/api/v1${p}`), post: (p, b) => call("post", p, b ?? {}), put: (p, b) => call("put", p, b), del: (p, b) => call("delete", p, b) };
}

const course = (over = {}) => ({
  type: "Course",
  title: "Python for Beginners",
  description: "Learn the basics of Python programming from scratch.",
  categoryId: "python",
  level: "Beginner",
  priceMinor: 0,
  sections: [{ title: "Start", lessons: [{ title: "Hello", isFreePreview: true }, { title: "Variables" }] }, { title: "Next", lessons: [{ title: "Loops" }] }],
  ...over,
});

async function world() {
  await makeUser("tutor@example.com", ["student", "tutor"], { name: "Alan Smith", tutorId: "t-alan" });
  await makeUser("admin@example.com", ["student", "admin"]);
  const checker = await makeUser("checker@example.com", ["student", "checker"]);
  await makeUser("ann@example.com", ["student"], { name: "Ann" });
  await makeUser("bob@example.com", ["student"], { name: "Bob" });
  return { tutor: await signIn("tutor@example.com"), admin: await signIn("admin@example.com"), checker: await signIn("checker@example.com"), ann: await signIn("ann@example.com"), bob: await signIn("bob@example.com"), checkerId: String(checker._id) };
}

async function publish(w, body) {
  const sub = (await w.tutor.post("/content", { ...(await fill(w.tutor, body)), submit: true }).expect(201)).body.data;
  await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checkerId }).expect(200);
  await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Clear and accurate content." }).expect(200);
  await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" }).expect(200);
  return sub.id;
}
const lessonIdsOf = async (w, courseId) => (await w.ann.get(`/catalog/courses/${courseId}`)).body.data.sections.flatMap((s) => s.lessons.map((l) => l.id));

describe("enrollment and progress (M5-FE-1…3)", () => {
  it("requires sign-in", async () => {
    await request(app).get("/api/v1/learning").expect(401);
  });

  it("enrolls in a free course once, counts it, and notifies the student and the Tutor", async () => {
    const w = await world();
    const id = await publish(w, course());
    expect((await w.ann.get("/learning").expect(200)).body.data).toEqual({ enrollments: {}, payments: [] });
    const first = await w.ann.post("/learning/enroll", { courseId: id }).expect(201);
    expect(first.body.data).toMatchObject({ courseId: id, completedLessonIds: [], lastLessonId: null });
    await w.ann.post("/learning/enroll", { courseId: id }).expect(200); // idempotent
    expect((await Content.findById(id)).enrolledCount).toBe(1);
    expect((await w.ann.get("/learning")).body.data.enrollments[id]).toBeTruthy();
    expect((await w.ann.get("/notifications")).body.data.items.some((n) => n.title.includes("enrolled in Python for Beginners"))).toBe(true);
    expect((await w.tutor.get("/notifications")).body.data.items.some((n) => n.title.includes("New student enrolled"))).toBe(true);
    await w.bob.post("/learning/enroll", { courseId: id }).expect(201);
    expect((await Content.findById(id)).enrolledCount).toBe(2);
    expect((await w.ann.get(`/catalog/courses/${id}`)).body.data.enrolledCount).toBe(2);
  });

  it("refuses paid, unpublished and unknown courses", async () => {
    const w = await world();
    const paid = await publish(w, course({ title: "Paid course", priceMinor: 1999 }));
    expect((await w.ann.post("/learning/enroll", { courseId: paid }).expect(402)).body.error.code).toBe("PAYMENT_REQUIRED");
    const draft = (await w.tutor.post("/content", course({ title: "Draft only" })).expect(201)).body.data.id;
    await w.ann.post("/learning/enroll", { courseId: draft }).expect(404);
    await w.ann.post("/learning/enroll", { courseId: "0123456789abcdef01234567" }).expect(404);
    await w.ann.post("/learning/enroll", { courseId: "not-an-id" }).expect(404);
    await w.ann.post("/learning/enroll", {}).expect(400);
  });

  it("tracks completed lessons and the last lesson, and keeps each student's progress separate", async () => {
    const w = await world();
    const id = await publish(w, course());
    const [l1, l2, l3] = await lessonIdsOf(w, id);
    await w.ann.put(`/learning/${id}/lessons/${l1}`, { completed: true }).expect(409); // not enrolled
    await w.ann.post("/learning/enroll", { courseId: id }).expect(201);
    await w.bob.post("/learning/enroll", { courseId: id }).expect(201);
    await w.ann.put(`/learning/${id}/lessons/${l1}`, { completed: true }).expect(200);
    const done = (await w.ann.put(`/learning/${id}/lessons/${l3}`, { completed: true }).expect(200)).body.data;
    expect(done.completedLessonIds.sort()).toEqual([l1, l3].sort());
    await w.ann.put(`/learning/${id}/lessons/${l3}`, { completed: true }).expect(200); // no duplicates
    expect((await w.ann.get("/learning")).body.data.enrollments[id].completedLessonIds).toHaveLength(2);
    const undone = (await w.ann.put(`/learning/${id}/lessons/${l1}`, { completed: false }).expect(200)).body.data;
    expect(undone.completedLessonIds).toEqual([l3]);
    expect((await w.bob.get("/learning")).body.data.enrollments[id].completedLessonIds).toEqual([]);
    expect((await w.ann.put(`/learning/${id}/last-lesson`, { lessonId: l2 }).expect(200)).body.data.lastLessonId).toBe(l2);
    await w.ann.put(`/learning/${id}/lessons/not-a-lesson`, { completed: true }).expect(404);
    await w.ann.put(`/learning/${id}/lessons/${l1}`, { completed: "yes" }).expect(400);
  });
});

describe("history, likes, comments and playlists (M4-FE-2…4)", () => {
  it("records history once per lesson, counts one view per user per day, and ignores the Tutor's own views", async () => {
    const w = await world();
    const id = await publish(w, course());
    const [l1, l2] = await lessonIdsOf(w, id);
    // A free-preview lesson is open to anyone signed in; other lessons need enrollment.
    await w.ann.post("/engage/history", { courseId: id, lessonId: l2 }).expect(403);
    expect((await w.ann.post("/engage/history", { courseId: id, lessonId: l1 }).expect(200)).body.data.counted).toBe(true);
    expect((await w.ann.post("/engage/history", { courseId: id, lessonId: l1 }).expect(200)).body.data.counted).toBe(false);
    await w.bob.post("/engage/history", { courseId: id, lessonId: l1 }).expect(200);
    await w.tutor.post("/engage/history", { courseId: id, lessonId: l1 }).expect(200);
    expect((await Content.findById(id)).views).toBe(2);
    await w.ann.post("/learning/enroll", { courseId: id }).expect(201);
    await w.ann.post("/engage/history", { courseId: id, lessonId: l2 }).expect(200);
    const state = (await w.ann.get("/engage/state")).body.data;
    expect(state.history.map((h) => h.lessonId)).toEqual([l2, l1]); // most recent first, one row per lesson
    expect(state.history[0]).toMatchObject({ courseId: id, courseTitle: "Python for Beginners" });
    expect((await w.bob.get("/engage/state")).body.data.history).toHaveLength(1);
    await w.ann.del("/engage/history", {}).expect(200);
    expect((await w.ann.get("/engage/state")).body.data.history).toEqual([]);
  });

  it("counts a standalone video's views and takes the title from the video, not the client", async () => {
    const w = await world();
    const id = await publish(w, { type: "Video", title: "Closures explained", description: "A clear explanation of closures.", categoryId: "javascript", level: "Intermediate", file: { name: "closures.mp4", sizeBytes: 1000, durationSec: 120 } });
    await w.ann.post("/engage/history", { courseId: id, lessonId: id, lessonTitle: "Spoofed" }).expect(200);
    expect((await Content.findById(id)).views).toBe(1);
    expect((await w.ann.get("/engage/state")).body.data.history[0]).toMatchObject({ lessonTitle: "Closures explained", courseTitle: "Closures explained" });
    await w.ann.post("/engage/history", { courseId: id, lessonId: "wrong" }).expect(404);
  });

  it("likes are per user and counted across users; comments validate, list and delete by owner or admin", async () => {
    const w = await world();
    const id = await publish(w, course());
    const [l1] = await lessonIdsOf(w, id);
    expect((await w.ann.put(`/engage/likes/${l1}`, { liked: true }).expect(200)).body.data).toEqual({ liked: true, likeCount: 1 });
    await w.ann.put(`/engage/likes/${l1}`, { liked: true }).expect(200);
    expect((await w.bob.put(`/engage/likes/${l1}`, { liked: true }).expect(200)).body.data.likeCount).toBe(2);
    expect((await w.ann.get("/engage/state")).body.data.likes).toEqual([l1]);
    expect((await w.ann.put(`/engage/likes/${l1}`, { liked: false }).expect(200)).body.data).toEqual({ liked: false, likeCount: 1 });
    const detail = (await w.bob.get(`/engage/lessons/${l1}`).expect(200)).body.data;
    expect(detail).toMatchObject({ likeCount: 1, liked: true, comments: [] });

    await w.ann.post(`/engage/lessons/${l1}/comments`, { text: "   " }).expect(400);
    await w.ann.post(`/engage/lessons/${l1}/comments`, { text: "x".repeat(501) }).expect(400);
    const c = (await w.ann.post(`/engage/lessons/${l1}/comments`, { text: "  Great lesson!  " }).expect(201)).body.data;
    expect(c).toMatchObject({ name: "Ann", text: "Great lesson!" });
    expect((await w.bob.get(`/engage/lessons/${l1}`)).body.data.comments).toHaveLength(1);
    await w.bob.del(`/engage/comments/${c.id}`, {}).expect(403);
    await w.admin.del(`/engage/comments/${c.id}`, {}).expect(200);
    await w.ann.del(`/engage/comments/${c.id}`, {}).expect(404);
    await request(app).get(`/api/v1/engage/lessons/${l1}`).expect(401);
  });

  it("the Tutor replies to and pins comments; learners like them; replies go with their comment (owner's request, 2026-12-14)", async () => {
    const w = await world();
    const id = await publish(w, course());
    const [l1] = await lessonIdsOf(w, id);
    const first = (await w.ann.post(`/engage/lessons/${l1}/comments`, { text: "First question" }).expect(201)).body.data;
    const second = (await w.bob.post(`/engage/lessons/${l1}/comments`, { text: "Second question" }).expect(201)).body.data;
    expect(first).toMatchObject({ parentId: null, byTutor: false, pinned: false, likeCount: 0, liked: false });
    // only the content's Tutor replies, and only to a top-level comment
    await w.bob.post(`/engage/lessons/${l1}/comments`, { text: "Me too", parentId: first.id }).expect(403);
    const reply = (await w.tutor.post(`/engage/lessons/${l1}/comments`, { text: "Good question!", parentId: first.id }).expect(201)).body.data;
    expect(reply).toMatchObject({ parentId: first.id, byTutor: true });
    await w.tutor.post(`/engage/lessons/${l1}/comments`, { text: "Nested", parentId: reply.id }).expect(404);
    expect((await w.ann.get("/notifications")).body.data.items.some((n) => /replied to your comment/.test(n.title))).toBe(true);
    // pinning: Tutor only, one per lesson, not replies; pinned comes first
    await w.ann.put(`/engage/comments/${first.id}/pin`, { pinned: true }).expect(403);
    await w.tutor.put(`/engage/comments/${reply.id}/pin`, { pinned: true }).expect(400);
    await w.tutor.put(`/engage/comments/${first.id}/pin`, { pinned: true }).expect(200);
    await w.tutor.put(`/engage/comments/${second.id}/pin`, { pinned: true }).expect(200);
    let list = (await w.ann.get(`/engage/lessons/${l1}`)).body.data;
    expect(list.canModerate).toBe(false);
    expect(list.comments.map((c) => [c.text, c.pinned])).toEqual([["Second question", true], ["First question", false], ["Good question!", false]]);
    expect((await w.tutor.get(`/engage/lessons/${l1}`)).body.data.canModerate).toBe(true);
    // likes on comments are per user
    expect((await w.ann.put(`/engage/comments/${second.id}/like`, { liked: true }).expect(200)).body.data).toEqual({ liked: true, likeCount: 1 });
    await w.ann.put(`/engage/comments/${second.id}/like`, { liked: true }).expect(200);
    expect((await w.bob.put(`/engage/comments/${second.id}/like`, { liked: true }).expect(200)).body.data.likeCount).toBe(2);
    list = (await w.ann.get(`/engage/lessons/${l1}`)).body.data;
    expect(list.comments[0]).toMatchObject({ likeCount: 2, liked: true });
    // the Tutor may delete a learner's comment; its replies go with it
    await w.tutor.del(`/engage/comments/${first.id}`, {}).expect(200);
    expect((await w.ann.get(`/engage/lessons/${l1}`)).body.data.comments.map((c) => c.text)).toEqual(["Second question"]);
  });

  it("chapters are cleaned, kept with each lesson and video, and shown in the catalog", async () => {
    const w = await world();
    const id = await publish(w, course({ sections: [{ title: "Start", lessons: [{ title: "Hello", chapters: [{ at: 30, title: " Setup " }, { at: 0, title: "Intro" }, { at: 30, title: "Dup" }, { at: 500, title: "Past the end" }, { at: 10, title: "" }] }] }] }));
    const lesson = (await w.ann.get(`/catalog/courses/${id}`)).body.data.sections[0].lessons[0];
    expect(lesson.chapters).toEqual([{ at: 0, title: "Intro" }, { at: 30, title: "Setup" }]);
    const vid = await publish(w, { type: "Video", title: "Closures", description: "Closures explained step by step.", categoryId: "javascript", chapters: [{ at: 5.7, title: "Why" }] });
    expect((await w.ann.get(`/catalog/videos/${vid}`)).body.data.chapters).toEqual([{ at: 5, title: "Why" }]);
  });

  it("follows a Tutor, counts followers, and tells followers about new content", async () => {
    const w = await world();
    await w.ann.put("/engage/follows/t-nobody", { following: true }).expect(404);
    await w.tutor.put("/engage/follows/t-alan", { following: true }).expect(400);
    expect((await w.ann.put("/engage/follows/t-alan", { following: true }).expect(200)).body.data).toEqual({ following: true, followers: 1 });
    await w.ann.put("/engage/follows/t-alan", { following: true }).expect(200);
    expect((await w.bob.put("/engage/follows/t-alan", { following: true }).expect(200)).body.data.followers).toBe(2);
    expect((await w.ann.get("/engage/follows")).body.data.items).toMatchObject([{ tutorId: "t-alan", name: "Alan Smith" }]);
    const id = await publish(w, course());
    expect((await w.ann.get("/notifications")).body.data.items.some((n) => n.title.includes("Alan Smith published") && n.href === `/courses/${id}`)).toBe(true);
    expect((await w.ann.get("/catalog/tutors/t-alan")).body.data.followers).toBe(2);
    const users = (await w.admin.get("/admin/users")).body.data.users;
    expect(users.find((u) => u.name === "Alan Smith").followers).toBe(2);
    expect((await w.bob.put("/engage/follows/t-alan", { following: false }).expect(200)).body.data).toEqual({ following: false, followers: 1 });
    // the Tutor sees who follows them; a private profile is listed without a name; learners can't read this list
    await User.updateOne({ email: "bob@example.com" }, { "privacy.profileVisible": false });
    await w.bob.put("/engage/follows/t-alan", { following: true, from: id }).expect(200);
    const mine = (await w.tutor.get("/engage/followers").expect(200)).body.data;
    // Where followers came from: Bob followed from the course, Ann from the profile.
    expect(mine.bySource).toEqual(expect.arrayContaining([expect.objectContaining({ contentId: id, type: "Course", followers: 1 }), { contentId: null, title: null, type: null, followers: 1 }]));
    expect(mine).toMatchObject({ total: 2, last28Days: 2 });
    expect(mine.items.map((f) => f.name)).toEqual(["Private learner", "Ann"]);
    expect(mine.byDay).toHaveLength(28);
    expect(mine.byDay.at(-1).followers).toBe(2);
    await w.ann.get("/engage/followers").expect(403);
    await request(app).get("/api/v1/engage/follows").expect(401);
  });

  it("playlists: Watch later exists, names are unique, items are added once, ownership is enforced", async () => {
    const w = await world();
    const id = await publish(w, course());
    const [l1] = await lessonIdsOf(w, id);
    const lists = (await w.ann.get("/engage/state")).body.data.playlists;
    expect(lists.map((p) => p.name)).toEqual(["Watch later"]);
    const mine = (await w.ann.post("/engage/playlists", { name: "Python basics" }).expect(201)).body.data;
    await w.ann.post("/engage/playlists", { name: "python BASICS" }).expect(400);
    await w.ann.post("/engage/playlists", { name: "  " }).expect(400);
    const added = (await w.ann.post(`/engage/playlists/${mine.id}/items`, { courseId: id, lessonId: l1 }).expect(201)).body.data;
    expect(added.items[0]).toMatchObject({ lessonId: l1, lessonTitle: "Hello", courseTitle: "Python for Beginners" });
    await w.ann.post(`/engage/playlists/${mine.id}/items`, { courseId: id, lessonId: l1 }).expect(409);
    await w.bob.post(`/engage/playlists/${mine.id}/items`, { courseId: id, lessonId: l1 }).expect(400); // not Bob's playlist
    await w.bob.del(`/engage/playlists/${mine.id}/items/${l1}`, {}).expect(404);
    expect((await w.ann.del(`/engage/playlists/${mine.id}/items/${l1}`, {}).expect(200)).body.data.items).toEqual([]);
    expect((await w.ann.get("/engage/state")).body.data.playlists.map((p) => p.name)).toEqual(["Watch later", "Python basics"]);
    // rename and delete own lists; Watch later stays; nobody touches another user's list
    const extra = (await w.ann.post("/engage/playlists", { name: "Revision" }).expect(201)).body.data;
    await w.ann.post("/engage/playlists", { name: "Exam prep" }).expect(201);
    await w.ann.put(`/engage/playlists/${extra.id}`, { name: "exam PREP" }).expect(400);
    expect((await w.ann.put(`/engage/playlists/${extra.id}`, { name: "Weekend" }).expect(200)).body.data.name).toBe("Weekend");
    await w.bob.put(`/engage/playlists/${extra.id}`, { name: "Mine now" }).expect(404);
    await w.bob.del(`/engage/playlists/${extra.id}`, {}).expect(404);
    const later = (await w.ann.get("/engage/state")).body.data.playlists.find((p) => p.name === "Watch later");
    await w.ann.put(`/engage/playlists/${later.id}`, { name: "Later" }).expect(400);
    await w.ann.del(`/engage/playlists/${later.id}`, {}).expect(400);
    await w.ann.del(`/engage/playlists/${extra.id}`, {}).expect(200);
    expect((await w.ann.get("/engage/state")).body.data.playlists.map((p) => p.name)).not.toContain("Weekend");
  });
});

describe("Tutor analytics (M9-FE-2, M9-FE-5)", () => {
  it("counts the Tutor's own published content from stored records, and only Tutors see it", async () => {
    const w = await world();
    await request(app).get("/api/v1/analytics/tutor").expect(401);
    await w.ann.get("/analytics/tutor").expect(403);
    const empty = (await w.tutor.get("/analytics/tutor").expect(200)).body.data;
    expect(empty).toMatchObject({ items: [], totals: { averageWatchPercent: null, published: 0, views: 0, enrollments: 0, completions: 0, likes: 0, comments: 0, askTutorQuestions: 0 } });
    expect(empty.viewsByDay).toHaveLength(30);
    expect(empty.viewsByDay.every((d) => d.views === 0)).toBe(true);

    const id = await publish(w, course());
    const [l1, l2, l3] = await lessonIdsOf(w, id);
    let row = (await w.tutor.get("/analytics/tutor")).body.data.items[0];
    expect(row).toMatchObject({ id, type: "Course", lessonCount: 3, views: 0, enrollments: 0, completions: 0, averageProgress: null }); // no enrollments is not 0%

    await w.ann.post("/learning/enroll", { courseId: id }).expect(201);
    await w.bob.post("/learning/enroll", { courseId: id }).expect(201);
    for (const l of [l1, l2, l3]) await w.ann.put(`/learning/${id}/lessons/${l}`, { completed: true }).expect(200);
    await w.ann.post("/engage/history", { courseId: id, lessonId: l1 }).expect(200);
    await w.bob.post("/engage/history", { courseId: id, lessonId: l1 }).expect(200);
    await w.ann.put(`/engage/likes/${l1}`, { liked: true }).expect(200);
    // Watch time: only the highest fraction per viewer and lesson is kept; the Tutor's own viewing is not recorded.
    await w.ann.post("/engage/watch-progress", { courseId: id, lessonId: l1, fraction: 0.8 }).expect(200);
    await w.ann.post("/engage/watch-progress", { courseId: id, lessonId: l1, fraction: 0.3 }).expect(200);
    await w.bob.post("/engage/watch-progress", { courseId: id, lessonId: l1, fraction: 0.4 }).expect(200);
    expect((await w.tutor.post("/engage/watch-progress", { courseId: id, lessonId: l1, fraction: 1 }).expect(200)).body.data.recorded).toBe(false);
    await w.ann.post("/engage/watch-progress", { courseId: id, lessonId: l1, fraction: 2 }).expect(400);
    await w.ann.post(`/engage/lessons/${l1}/comments`, { text: "Great start" }).expect(201);
    // Follower analytics: a follow from this course counts for it; a made-up source counts for none.
    await w.bob.put("/engage/follows/t-alan", { following: true, from: id }).expect(200);
    await w.ann.put("/engage/follows/t-alan", { following: true, from: "000000000000000000000000" }).expect(200);

    const data = (await w.tutor.get("/analytics/tutor")).body.data;
    expect(data.items[0].followersGained).toBe(1);
    expect(data.totals.followersGained).toBe(1);
    row = data.items[0];
    expect(row).toMatchObject({ views: 2, averageWatchPercent: 60, enrollments: 2, completions: 1, averageProgress: 50, likes: 1, comments: 1, askTutorQuestions: 0 });
    expect(data.totals.averageWatchPercent).toBe(60);
    expect(data.viewsByDay.at(-1)).toEqual({ day: new Date().toISOString().slice(0, 10), views: 2 });
    expect(data.totals).toMatchObject({ published: 1, views: 2, enrollments: 2, completions: 1, likes: 1, comments: 1 });
    // A chosen range (7, 30 or 90 days) and one item; another range falls back to 30 days; someone else's item is refused.
    const week = (await w.tutor.get(`/analytics/tutor?days=7&contentId=${id}`).expect(200)).body.data;
    expect(week).toMatchObject({ range: 7, focus: id });
    expect(week.viewsByDay).toHaveLength(7);
    expect(week.viewsByDay.at(-1).views).toBe(2);
    expect((await w.tutor.get("/analytics/tutor?days=12").expect(200)).body.data.viewsByDay).toHaveLength(30);
    expect((await w.tutor.get("/analytics/tutor?days=90").expect(200)).body.data.viewsByDay).toHaveLength(90);
    await w.tutor.get("/analytics/tutor?contentId=000000000000000000000000").expect(404);

    // Another Tutor sees only their own (empty) analytics.
    await makeUser("tutor2@example.com", ["student", "tutor"], { name: "Grace", tutorId: "t-grace" });
    expect((await (await signIn("tutor2@example.com")).get("/analytics/tutor")).body.data.items).toEqual([]);
  });
});
