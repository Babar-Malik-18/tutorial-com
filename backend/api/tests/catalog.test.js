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
beforeEach(() => mongoose.connection.db.dropDatabase());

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
const anon = { get: (p) => request(app).get(`/api/v1${p}`) };

const course = (over = {}) => ({
  type: "Course",
  title: "Python for Beginners",
  description: "Learn the basics of Python programming from scratch.",
  categoryId: "python",
  level: "Beginner",
  priceMinor: 0,
  sections: [{ title: "Start", lessons: [{ title: "Hello" }, { title: "Variables" }] }, { title: "Next", lessons: [{ title: "Loops" }] }],
  ...over,
});

async function world() {
  await makeUser("tutor@example.com", ["student", "tutor"], { name: "Alan Smith", tutorId: "t-alan", headline: "Python educator", bio: "Teaches Python." });
  await makeUser("tutor2@example.com", ["student", "tutor"], { name: "Sara Khan", tutorId: "t-sara", headline: "Front-end engineer", bio: "Teaches JS." });
  await makeUser("admin@example.com", ["student", "admin"]);
  const checker = await makeUser("checker@example.com", ["student", "checker"]);
  return { tutor: await signIn("tutor@example.com"), tutor2: await signIn("tutor2@example.com"), admin: await signIn("admin@example.com"), checker: await signIn("checker@example.com"), checkerId: String(checker._id) };
}

/** The real workflow: submit, forward to a Checker, recommend Approve, Admin publishes. */
async function publish(w, body, tutor = w.tutor) {
  const sub = (await tutor.post("/content", { ...(await fill(tutor, body)), submit: true }).expect(201)).body.data;
  await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checkerId }).expect(200);
  await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Clear and accurate content." }).expect(200);
  await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" }).expect(200);
  return sub.id;
}

describe("public catalog (M8-FE-1/3/4/6, M5-FE-1)", () => {
  it("lists only published courses and needs no sign-in", async () => {
    const w = await world();
    expect((await anon.get("/catalog/courses").expect(200)).body.data.items).toEqual([]);
    const draft = (await w.tutor.post("/content", course({ title: "Draft course" })).expect(201)).body.data;
    const submitted = (await w.tutor.post("/content", { ...(await fill(w.tutor, course({ title: "Submitted course" }))), submit: true }).expect(201)).body.data;
    const id = await publish(w, course({ title: "Published course" }));
    const list = (await anon.get("/catalog/courses").expect(200)).body.data.items;
    expect(list.map((c) => c.title)).toEqual(["Published course"]);
    await anon.get(`/catalog/courses/${draft.id}`).expect(404);
    await anon.get(`/catalog/courses/${submitted.id}`).expect(404);
    await anon.get(`/catalog/courses/${id}`).expect(200);
    await anon.get("/catalog/courses/not-an-id").expect(404);
  });

  it("assigns stable lesson ids at publication and returns the curriculum only on the detail endpoint", async () => {
    const w = await world();
    const id = await publish(w, course());
    const detail = (await anon.get(`/catalog/courses/${id}`).expect(200)).body.data;
    expect(detail.lessonCount).toBe(3);
    const lessons = detail.sections.flatMap((s) => s.lessons);
    expect(lessons.every((l) => /^l-[a-f0-9-]{36}$/.test(l.id))).toBe(true);
    expect(new Set(lessons.map((l) => l.id)).size).toBe(3);
    const again = (await anon.get(`/catalog/courses/${id}`).expect(200)).body.data;
    expect(again.sections).toEqual(detail.sections); // ids do not change between reads
    const summary = (await anon.get("/catalog/courses").expect(200)).body.data.items[0];
    expect(summary.sections).toBeUndefined();
    expect(summary).toMatchObject({ lessonCount: 3, priceMinor: 0, currency: "USD", views: 0, enrolledCount: 0, status: "Published" });
  });

  it("never exposes owner ids, reviewer comments, admin notes or e-mail addresses (NFR-11, NFR-16)", async () => {
    const w = await world();
    const id = await publish(w, course());
    await Content.updateOne({ _id: id }, { adminNote: "internal note", checkerComments: "secret comment" });
    const text = JSON.stringify([(await anon.get("/catalog/courses").expect(200)).body, (await anon.get(`/catalog/courses/${id}`).expect(200)).body, (await anon.get("/catalog/tutors/t-alan").expect(200)).body]);
    for (const leak of ["ownerId", "checkerId", "checkerComments", "secret comment", "internal note", "adminNote", "example.com", "passwordHash", "recommendation"]) expect(text).not.toContain(leak);
    expect(JSON.parse(text)[1].data.tutor).toEqual({ id: "t-alan", name: "Alan Smith", headline: "Python educator", bio: "Teaches Python." });
  });

  it("hides removed and returned content", async () => {
    const w = await world();
    const a = await publish(w, course({ title: "Will be removed" }));
    await publish(w, course({ title: "Stays" }));
    await w.admin.del(`/content/${a}`, { reason: "Removed for a policy breach." }).expect(200);
    expect((await anon.get("/catalog/courses").expect(200)).body.data.items.map((c) => c.title)).toEqual(["Stays"]);
    await anon.get(`/catalog/courses/${a}`).expect(404);
  });

  it("searches title, description and tutor name, all terms required, case-insensitively", async () => {
    const w = await world();
    await publish(w, course({ title: "Python for Beginners" }));
    await publish(w, course({ title: "Async JavaScript", description: "Promises, async and await in depth.", categoryId: "javascript", level: "Intermediate", priceMinor: 1999 }), w.tutor2);
    const titles = async (qs) => (await anon.get(`/catalog/courses?${qs}`).expect(200)).body.data.items.map((c) => c.title);
    expect(await titles("q=PYTHON")).toEqual(["Python for Beginners"]);
    expect(await titles("q=promises")).toEqual(["Async JavaScript"]); // description
    expect(await titles("q=sara")).toEqual(["Async JavaScript"]); // tutor name
    expect(await titles("q=async+await")).toEqual(["Async JavaScript"]);
    expect(await titles("q=python+await")).toEqual([]); // every term must match
    expect(await titles("q=nothing-matches")).toEqual([]);
    expect(await titles("q=c%2B%2B")).toEqual([]); // regex characters are plain text
    expect(await titles("q=(")).toEqual([]);
  });

  it("finds what learners actually type: a language, a level, a lesson, whole short words and misspellings", async () => {
    const w = await world();
    await publish(w, course({ title: "First Steps", description: "How to explain a program." }));
    await publish(w, course({ title: "Async Deep Dive", description: "Promises in depth, one step at a time.", categoryId: "javascript", level: "Intermediate", priceMinor: 1999 }), w.tutor2);
    await publish(w, course({ title: "Classes and Objects", description: "Object orientation, one step at a time.", categoryId: "java", level: "Advanced" }), w.tutor2);
    const search = async (q, more = "") => (await anon.get(`/catalog/courses?q=${encodeURIComponent(q)}${more}`).expect(200)).body;
    const titles = async (q, more) => (await search(q, more)).data.items.map((c) => c.title);
    expect(await titles("python")).toEqual(["First Steps"]); // only its programming language says so
    expect(await titles("js")).toEqual(["Async Deep Dive"]);
    expect(await titles("java")).toEqual(["Classes and Objects"]); // Java is not JavaScript
    expect(await titles("how to learn python tutorial")).toEqual(["First Steps"]); // filler words are left out
    expect(await titles("free python for beginners")).toEqual(["First Steps"]);
    expect(await titles("loops")).toHaveLength(3); // a lesson title
    expect(await titles("ai")).toEqual([]); // not "explain"
    expect(await titles("async-deep, dive!")).toEqual(["Async Deep Dive"]);
    // A misspelling is corrected, and the answer says so; a filter alone never causes a correction.
    expect((await search("pythn")).meta).toMatchObject({ total: 1, correctedTo: "python" });
    expect((await search("javascirpt")).meta).toMatchObject({ total: 1, correctedTo: "javascript" });
    expect((await search("python")).meta.correctedTo).toBeUndefined();
    expect((await search("python", "&level=Advanced")).meta).toMatchObject({ total: 0 });
    expect((await search("python", "&level=Advanced")).meta.correctedTo).toBeUndefined();
    expect((await search("haskell")).meta).toMatchObject({ total: 0 });
    const suggest = async (q) => (await anon.get(`/catalog/suggest?q=${encodeURIComponent(q)}`).expect(200)).body.data.items.map((i) => i.title);
    expect(await suggest("javasc")).toEqual(["Async Deep Dive"]);
    expect(await suggest("variables")).toHaveLength(3); // a lesson title, when no title or language matches
    expect(await suggest("pythn")).toEqual(["First Steps"]);
    const tutors = async (q) => (await anon.get(`/catalog/tutors?q=${encodeURIComponent(q)}`).expect(200)).body.data.items.map((t) => [t.name, t.match]);
    expect(await tutors("java")).toEqual([["Sara Khan", "language"]]);
    expect(await tutors("python")).toEqual([["Alan Smith", "name"]]); // the headline
    expect(await tutors("smiht")).toEqual([["Alan Smith", "name"]]);
  });

  it("filters by language, level and price, and rejects unsupported values", async () => {
    const w = await world();
    await publish(w, course({ title: "Free Python" }));
    await publish(w, course({ title: "Paid JS", categoryId: "javascript", level: "Advanced", priceMinor: 2500 }), w.tutor2);
    const titles = async (qs) => (await anon.get(`/catalog/courses?${qs}`).expect(200)).body.data.items.map((c) => c.title);
    expect(await titles("category=python")).toEqual(["Free Python"]);
    expect(await titles("level=Advanced")).toEqual(["Paid JS"]);
    expect(await titles("price=free")).toEqual(["Free Python"]);
    expect(await titles("price=paid")).toEqual(["Paid JS"]);
    expect(await titles("category=javascript&price=free")).toEqual([]);
    expect(await titles("category=&level=&price=&sort=")).toHaveLength(2); // empty filters mean "any"
    // YouTube-like filters (2026-12-13): upload date, length and sort by rating.
    expect(await titles("uploaded=today")).toHaveLength(2);
    expect(await titles("uploaded=hour&sort=rating")).toHaveLength(2);
    const lengths = (await anon.get("/catalog/courses").expect(200)).body.data.items.map((c) => c.durationSec);
    const bucket = (sec) => (sec < 240 ? "short" : sec < 1200 ? "medium" : "long");
    for (const d of ["short", "medium", "long"]) expect(await titles(`duration=${d}`)).toHaveLength(lengths.filter((sec) => bucket(sec) === d).length);
    for (const bad of ["category=cooking", "level=Expert", "price=cheap", "sort=cheapest", "uploaded=decade", "duration=huge"]) await anon.get(`/catalog/courses?${bad}`).expect(400);
    await anon.get(`/catalog/courses?q=${"x".repeat(101)}`).expect(400);
  });

  it("sorts by newest, most viewed and relevance", async () => {
    const w = await world();
    const a = await publish(w, course({ title: "Alpha", description: "Covers a python topic." }));
    const b = await publish(w, course({ title: "Python Beta", description: "Another topic, covered in depth." }));
    await Content.updateOne({ _id: a }, { publishedAt: new Date("2026-01-01"), views: 500 });
    await Content.updateOne({ _id: b }, { publishedAt: new Date("2026-06-01"), views: 5 });
    const titles = async (qs) => (await anon.get(`/catalog/courses?${qs}`).expect(200)).body.data.items.map((c) => c.title);
    expect(await titles("sort=newest")).toEqual(["Python Beta", "Alpha"]);
    expect(await titles("sort=most-viewed")).toEqual(["Alpha", "Python Beta"]);
    expect(await titles("q=python")).toEqual(["Python Beta", "Alpha"]); // a title match outranks a description match
    expect(await titles("")).toEqual(["Alpha", "Python Beta"]); // no query: trending (views and enrollments)
    const trending = (await anon.get("/catalog/courses").expect(200)).body.data.items;
    expect(trending[0].trendingScore).toBe(500);
  });

  it("paginates with the standard meta block", async () => {
    const w = await world();
    for (const n of [1, 2, 3]) await publish(w, course({ title: `Course number ${n}` }));
    const res = await anon.get("/catalog/courses?limit=2&page=2&sort=newest").expect(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3, pages: 2 });
    expect((await anon.get("/catalog/courses?limit=9999").expect(200)).body.meta.limit).toBe(100);
  });

  it("respects a private profile: the tutor shows by name only", async () => {
    const w = await world();
    const id = await publish(w, course());
    await User.updateOne({ tutorId: "t-alan" }, { "privacy.profileVisible": false });
    const tutor = (await anon.get(`/catalog/courses/${id}`).expect(200)).body.data.tutor;
    expect(tutor).toEqual({ id: "t-alan", name: "Alan Smith", headline: "", bio: "" });
  });

  it("serves categories, published standalone videos and public tutor profiles", async () => {
    const w = await world();
    const cats = (await anon.get("/catalog/categories").expect(200)).body.data.items;
    expect(cats.map((c) => c.id)).toEqual(["python", "javascript", "java", "cpp", "csharp", "php"]);
    expect(cats.find((c) => c.id === "cpp").name).toBe("C++");
    await publish(w, { type: "Video", title: "Closures explained", description: "How closures capture variables.", categoryId: "javascript", file: { name: "a.mp4", sizeBytes: 10, mimeType: "video/mp4" } });
    await publish(w, course());
    const videos = (await anon.get("/catalog/videos").expect(200)).body.data.items;
    expect(videos).toHaveLength(1);
    expect(videos[0]).toMatchObject({ title: "Closures explained", categoryId: "javascript", views: 0 });
    expect((await anon.get("/catalog/videos?q=closures").expect(200)).body.data.items).toHaveLength(1);
    expect((await anon.get("/catalog/videos?q=python").expect(200)).body.data.items).toHaveLength(0);
    expect((await anon.get("/catalog/courses").expect(200)).body.data.items).toHaveLength(1); // videos are not courses
    expect((await anon.get("/catalog/tutors/t-alan").expect(200)).body.data).toMatchObject({ id: "t-alan", name: "Alan Smith", publishedCount: 2 });
    await anon.get("/catalog/tutors/t-unknown").expect(404);
  });
});

describe("tutor profiles, tutor search and suggestions (G11, M8-FE-1)", () => {
  const video = (over = {}) => ({ type: "Video", title: "Closures explained", description: "How closures capture variables.", categoryId: "javascript", ...over });

  it("a profile shows the Tutor and totals; their videos and courses can be listed; tutors can be searched", async () => {
    const w = await world();
    await publish(w, course({ title: "Python for Beginners" }));
    const vid = await publish(w, video({ title: "Python decorators" }));
    await publish(w, video({ title: "Flexbox layouts" }), w.tutor2);
    await w.tutor.post("/content", course({ title: "Unpublished draft" })).expect(201);

    const profile = (await anon.get("/catalog/tutors/t-alan").expect(200)).body.data;
    expect(profile).toMatchObject({ id: "t-alan", name: "Alan Smith", headline: "Python educator", videoCount: 1, courseCount: 1, publishedCount: 2, views: 0, students: 0 });
    await anon.get("/catalog/tutors/t-nobody").expect(404);

    expect((await anon.get("/catalog/videos?tutor=t-alan").expect(200)).body.data.items.map((v) => v.title)).toEqual(["Python decorators"]);
    expect((await anon.get("/catalog/courses?tutor=t-alan").expect(200)).body.data.items.map((c) => c.title)).toEqual(["Python for Beginners"]);
    expect((await anon.get("/catalog/courses?tutor=t-sara").expect(200)).body.data.items).toEqual([]);
    expect((await anon.get(`/catalog/videos/${vid}`).expect(200)).body.data).toMatchObject({ id: vid, title: "Python decorators", tutor: { name: "Alan Smith" } });

    expect((await anon.get("/catalog/tutors?q=sara").expect(200)).body.data.items.map((t) => t.name)).toEqual(["Sara Khan"]);
    expect((await anon.get("/catalog/tutors?q=python").expect(200)).body.data.items.map((t) => t.name)).toEqual(["Alan Smith"]); // headline matches
    expect((await anon.get("/catalog/tutors").expect(200)).body.data.items).toHaveLength(2);
  });

  it("suggests matching Tutors and titles as the visitor types, published content only", async () => {
    const w = await world();
    await publish(w, video({ title: "Python decorators" }));
    await w.tutor.post("/content", video({ title: "Python secret draft" })).expect(201);
    const items = (await anon.get("/catalog/suggest?q=pyth").expect(200)).body.data.items;
    expect(items).toEqual([{ kind: "video", id: expect.any(String), title: "Python decorators", subtitle: "Alan Smith" }]);
    // a Tutor's name brings up the Tutor first, then their published content
    const alan = (await anon.get("/catalog/suggest?q=alan").expect(200)).body.data.items;
    expect(alan.map((i) => [i.kind, i.title])).toEqual([["tutor", "Alan Smith"], ["video", "Python decorators"]]);
    expect(alan[0]).toMatchObject({ id: "t-alan", subtitle: expect.any(String) });
    await anon.get("/catalog/suggest?q=").expect(400);
  });
});
