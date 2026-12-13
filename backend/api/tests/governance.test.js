import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Appeal, AuthToken, Content, Enrollment, ModerationCase, Notification, Report, User } from "../src/models/index.js";
import { TEST_UPLOAD_DIR } from "./helpers.js";
import { createDevMailer } from "../src/lib/mailer.js";

const PASSWORD = "Strong#Pass123";
const DAY = 24 * 60 * 60 * 1000;
let mongod;
let app;
let mailer;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  mailer = createDevMailer();
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR }), mailer, logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
});

const cookieValue = (res, name) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).find((c) => c.startsWith(`${name}=`))?.split("=")[1];
const makeUser = async (email, roles, extra = {}) => User.create({ name: email.split("@")[0], email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles, ...extra });
async function signIn(email) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD });
  expect(res.status).toBe(200);
  const csrf = cookieValue(res, "csrf");
  return {
    get: (p) => agent.get(`/api/v1${p}`),
    post: (p, b) => agent.post(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}),
    put: (p, b) => agent.put(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}),
    patch: (p, b) => agent.patch(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}),
  };
}
const course = (owner, extra = {}) =>
  Content.create({ type: "Course", ownerId: owner._id, tutorId: "t-one", tutorName: "tutor", title: "JS Basics", status: "Published", publishedAt: new Date(), sections: [{ id: "s-1", title: "Start", lessons: [{ id: "l-1", title: "One" }, { id: "l-2", title: "Two" }] }], ...extra });

describe("staff credentials and requests", () => {
  it("Checkers can't change their own password or email; they ask the Admin, who answers; Admins keep self-service", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const checkerUser = await makeUser("checker@example.com", ["checker"]);
    await makeUser("student@example.com", ["student"]);
    const admin = await signIn("admin@example.com");
    const checker = await signIn("checker@example.com");
    expect((await checker.post("/auth/change-password/code", { currentPassword: PASSWORD }).expect(403)).body.error.message).toMatch(/administrator/);
    await checker.post("/auth/change-email", { newEmail: "new@example.com", password: PASSWORD }).expect(403);
    // Students and Admins keep the self-service flow (with the emailed code).
    await (await signIn("student@example.com")).post("/auth/change-password/code", { currentPassword: PASSWORD }).expect(200);
    await admin.post("/auth/change-password/code", { currentPassword: PASSWORD }).expect(200);
    // A forgotten Checker password: no reset link, a note to ask the administrator instead.
    mailer.outbox.length = 0;
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "checker@example.com" }).expect(200);
    expect(mailer.outbox.at(-1)).toMatchObject({ kind: "notification", title: expect.stringMatching(/administrator/) });
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "admin@example.com" }).expect(200);
    expect(await AuthToken.exists({ type: "reset" })).toBeTruthy(); // Admins get a normal reset link

    // Requests: Checkers only, one pending request of a kind at a time; there are no "more Checkers" requests.
    await admin.post("/team/requests", { kind: "password", message: "Admins change their own" }).expect(403);
    await checker.post("/team/requests", { kind: "checkers", count: 2, message: "We need more help here" }).expect(400);
    const asked = (await checker.post("/team/requests", { kind: "email", newEmail: "c2@example.com", message: "My old inbox was closed" }).expect(201)).body.data.request;
    await checker.post("/team/requests", { kind: "email", newEmail: "c3@example.com", message: "My old inbox was closed" }).expect(409);
    expect(await Notification.exists({ title: /asks for a new email/ })).toBeTruthy();
    expect((await admin.get("/admin/staff/requests").expect(200)).body.data.items).toHaveLength(1);
    await checker.get("/admin/staff/requests").expect(403);
    await admin.post(`/admin/staff/requests/${asked.id}/decide`, { status: "Declined", response: "no" }).expect(400); // a reason is needed
    // The Admin changes the Checker's email; the Checker is signed out.
    await admin.patch(`/admin/staff/${checkerUser._id}`, { email: "c2@example.com" }).expect(200);
    await checker.get("/auth/me").expect(401);
    await admin.post(`/admin/staff/requests/${asked.id}/decide`, { status: "Done", response: "" }).expect(200);
    await admin.post(`/admin/staff/requests/${asked.id}/decide`, { status: "Done", response: "" }).expect(409);
    expect(await User.findById(checkerUser._id)).toMatchObject({ email: "c2@example.com" });
    expect((await (await signIn("c2@example.com")).get("/team/requests/mine").expect(200)).body.data.items[0]).toMatchObject({ status: "Done" });
  });
});

describe("Checkers: workload limit and warnings", () => {
  it("a Checker takes at most 5 items; Admins give warnings by level; 3 points ask the Admin to decide", async () => {
    const adminUser = await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const busy = await makeUser("busy@example.com", ["checker"]);
    const free = await makeUser("free@example.com", ["checker"]);
    const items = await Promise.all([...Array(6)].map((_, i) => Content.create({ type: "Video", ownerId: tutor._id, tutorId: "t-one", title: `V${i}`, status: i < 5 ? "WithChecker" : "Submitted", checkerId: i < 5 ? busy._id : null })));
    const admin = await signIn("admin@example.com");
    const checkers = (await admin.get("/reviews/checkers").expect(200)).body.data;
    expect(checkers.limit).toBe(5);
    expect(checkers.items.find((c) => c.name === "busy")).toMatchObject({ load: 5, available: false });
    const full = await admin.post(`/reviews/${items[5]._id}/assign`, { checkerId: String(busy._id) }).expect(409);
    expect(full.body.error.code).toBe("CHECKER_FULL");
    await admin.post(`/reviews/${items[5]._id}/assign`, { checkerId: String(free._id) }).expect(200);

    await admin.post(`/team/checkers/${busy._id}/warnings`, { reason: "short" }).expect(400);
    await admin.post(`/team/checkers/${busy._id}/warnings`, { level: "mild", reason: "Missed the review deadline" }).expect(400);
    let res = await admin.post(`/team/checkers/${busy._id}/warnings`, { reason: "Missed the review deadline" }).expect(201);
    expect(res.body.data).toMatchObject({ warnings: 1, warningPoints: 1, needsDecision: false });
    res = await admin.post(`/team/checkers/${busy._id}/warnings`, { level: "serious", reason: "Approved content with copied lessons" }).expect(201);
    expect(res.body.data).toMatchObject({ warnings: 2, warningPoints: 3, needsDecision: true });
    expect(await Notification.exists({ userId: adminUser._id, title: /3 warning points/ })).toBeTruthy();
    expect(await Notification.exists({ userId: busy._id, title: /serious warning/ })).toBeTruthy();
    const mine = (await (await signIn("busy@example.com")).get("/team/warnings/mine").expect(200)).body.data.items;
    expect(mine.map((w) => w.level)).toEqual(["serious", "warning"]);
    expect((await admin.get("/team/checkers").expect(200)).body.data.items.find((c) => c.name === "busy")).toMatchObject({ warnings: 2, warningPoints: 3, needsDecision: true });
    expect((await admin.get("/admin/staff").expect(200)).body.data.staff.find((m) => m.email === "busy@example.com").stats).toMatchObject({ warnings: 2, warningPoints: 3, needsDecision: true });
    await admin.post(`/admin/staff/${busy._id}/warnings/clear`, { reason: "Talked it through; workload was too high" }).expect(200);
    expect((await admin.get("/team/checkers").expect(200)).body.data.items.find((c) => c.name === "busy").warnings).toBe(0);
    // A critical warning alone needs a decision.
    res = await admin.post(`/team/checkers/${free._id}/warnings`, { level: "critical", reason: "Shared a Tutor's private files" }).expect(201);
    expect(res.body.data).toMatchObject({ warnings: 1, warningPoints: 3, needsDecision: true });
  });
});

describe("reports", () => {
  it("Admins see an item after more than 5 reports, then allow it, warn the Tutor or remove it with a reason", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const c = await course(tutor);
    const tutorAgent = await signIn("tutor@example.com");
    await tutorAgent.post("/reports", { contentId: String(c._id), reason: "spam" }).expect(400); // own content
    const learners = await Promise.all([...Array(14)].map((_, i) => makeUser(`l${i}@example.com`, ["student"])));
    const agents = await Promise.all(learners.map((u) => signIn(u.email)));
    await agents[0].post("/reports", { contentId: String(c._id), lessonId: "nope", reason: "spam" }).expect(400);
    await agents[0].post("/reports", { contentId: String(c._id), lessonId: "l-2", reason: "wrong", details: "Lesson two is outdated" }).expect(201);
    await agents[0].post("/reports", { contentId: String(c._id), lessonId: "l-2", reason: "spam" }).expect(409); // once per lesson
    const admin = await signIn("admin@example.com");
    for (const a of agents.slice(1, 5)) await a.post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0); // 5 is not more than 5
    await agents[5].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    const list = (await admin.get("/moderation/cases").expect(200)).body.data;
    expect(list.thresholds).toEqual({ critical: 1000, serious: 50, warning: 5 });
    expect(list.counts).toEqual({ warning: 1, serious: 0, critical: 0 });
    const [item] = list.items;
    expect(item).toMatchObject({ pending: 6, total: 6, level: "warning", reasons: { spam: 5, wrong: 1 } });
    expect(await Notification.exists({ title: /^Warning: .* reported 6 times/ })).toBeTruthy();
    const detail = (await admin.get(`/moderation/cases/${item.id}`).expect(200)).body.data;
    expect(detail.reports.find((r) => r.reason === "wrong")).toMatchObject({ lessonTitle: "Two", details: "Lesson two is outdated" });
    expect(detail.reports[0].userId).toBeUndefined(); // reporters stay anonymous
    await admin.post(`/moderation/cases/${item.id}/allow`, { reason: "Checked: content is accurate" }).expect(200);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0);
    // Reported again, mostly for dangerous content: one level higher.
    for (const a of agents.slice(6, 13)) await a.post("/reports", { contentId: String(c._id), reason: "dangerous" }).expect(201);
    const [again] = (await admin.get("/moderation/cases").expect(200)).body.data.items;
    expect(again).toMatchObject({ pending: 7, total: 13, level: "serious" });
    await admin.post(`/moderation/cases/${item.id}/warn`, { reason: "short" }).expect(400);
    await admin.post(`/moderation/cases/${item.id}/warn`, { reason: "Add a safety note to lesson two" }).expect(200);
    expect(await Notification.exists({ userId: tutor._id, title: /Warning about/ })).toBeTruthy();
    expect(await Content.findById(c._id)).toMatchObject({ status: "Published" });
    expect(await ModerationCase.findById(item.id)).toMatchObject({ warned: 1, lastAction: "warned", pending: 0 });
    await admin.post(`/moderation/cases/${item.id}/remove`, { reason: "Copied from another course" }).expect(200);
    expect(await Content.findById(c._id)).toMatchObject({ status: "Removed", removalReason: "Copied from another course" });
    await agents[13].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(404); // no longer public
  });

  it("orders items by severity: over 50 is serious, over 1000 critical", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const [a, b, d] = await Promise.all(["A", "B", "D"].map((t) => course(tutor, { title: t })));
    await ModerationCase.create({ contentId: a._id, total: 8, pending: 8 });
    await ModerationCase.create({ contentId: b._id, total: 1200, pending: 1001 });
    await ModerationCase.create({ contentId: d._id, total: 60, pending: 51 });
    const admin = await signIn("admin@example.com");
    const data = (await admin.get("/moderation/cases").expect(200)).body.data;
    expect(data.items.map((i) => [i.title, i.level])).toEqual([["B", "critical"], ["D", "serious"], ["A", "warning"]]);
    expect(data.counts).toEqual({ warning: 1, serious: 1, critical: 1 });
    await admin.post(`/moderation/cases/${data.items[0].id}/forward`, { adminId: "x" }).expect(404); // no forwarding any more
  });
});

describe("appeals", () => {
  it("a Tutor appeals an Admin's removal at most twice: within 30 days, then 30 days after a rejection", async () => {
    const adminUser = await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const c = await course(tutor);
    const admin = await signIn("admin@example.com");
    const t = await signIn("tutor@example.com");
    await t.post(`/content/${c._id}/appeals`, { message: "This was never removed, so nothing to appeal." }).expect(409);
    await admin.post(`/moderation/cases/000000000000000000000000/allow`, { reason: "Nothing here to allow" }).expect(404);
    await request(app).get(`/api/v1/content/${c._id}/appeals`).expect(401);
    const removed = await Content.findByIdAndUpdate(c._id, { status: "Removed", previousStatus: "Published", removedAt: new Date(), removedBy: adminUser._id, removalReason: "Reported as copied" }, { returnDocument: "after" });
    expect((await t.get(`/content/${c._id}/appeals`).expect(200)).body.data).toMatchObject({ canAppeal: true });
    await t.post(`/content/${c._id}/appeals`, { message: "short" }).expect(400);
    const first = (await t.post(`/content/${c._id}/appeals`, { message: "I wrote every lesson myself; here is my draft history." }).expect(201)).body.data.appeal;
    expect(first.number).toBe(1);
    await t.post(`/content/${c._id}/appeals`, { message: "Another appeal while the first waits for a decision." }).expect(409);
    // The Admin decides; there is no forwarding.
    expect((await admin.get("/moderation/appeals").expect(200)).body.data.items).toHaveLength(1);
    expect(await Notification.exists({ userId: adminUser._id, title: /Appeal 1 of 2/ })).toBeTruthy();
    await t.post(`/moderation/appeals/${first.id}/decide`, { decision: "Restore", reason: "The Tutor tries to decide" }).expect(403);
    await admin.post(`/moderation/appeals/${first.id}/decide`, { decision: "Reject", reason: "The lessons match another course" }).expect(200);
    const state = (await t.get(`/content/${c._id}/appeals`).expect(200)).body.data;
    expect(state).toMatchObject({ canAppeal: false });
    expect(state.nextAppealAt).toBeTruthy();
    // 30 days after the rejection, the second and last appeal.
    await Appeal.updateOne({ _id: first.id }, { decidedAt: new Date(Date.now() - 31 * DAY) });
    const second = (await t.post(`/content/${c._id}/appeals`, { message: "New evidence: my recordings with timestamps." }).expect(201)).body.data.appeal;
    expect(second.number).toBe(2);
    await admin.post(`/moderation/appeals/${second.id}/decide`, { decision: "Restore", reason: "The new evidence shows original work" }).expect(200);
    expect(await Content.findById(c._id)).toMatchObject({ status: "Published", removalReason: null });
    // A removal over 30 days ago can't be appealed.
    await Content.updateOne({ _id: c._id }, { status: "Removed", removedAt: new Date(removed.removedAt.getTime() - 40 * DAY), removedBy: adminUser._id });
    expect((await t.get(`/content/${c._id}/appeals`).expect(200)).body.data).toMatchObject({ canAppeal: false, why: expect.stringMatching(/30-day/) });
  });
});

describe("course ratings", () => {
  it("only learners who finished rate a course; the average is public, comments are for the Tutor and Admins", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const c = await course(tutor);
    const [a, b, other] = await Promise.all(["a", "b", "o"].map((n) => makeUser(`${n}@example.com`, ["student"])));
    await Enrollment.create({ userId: a._id, courseId: c._id, completedLessonIds: ["l-1", "l-2"] });
    await Enrollment.create({ userId: b._id, courseId: c._id, completedLessonIds: ["l-1", "l-2"] });
    await Enrollment.create({ userId: other._id, courseId: c._id, completedLessonIds: ["l-1"] });
    const la = await signIn("a@example.com");
    const lo = await signIn("o@example.com");
    expect((await lo.get(`/course-reviews/${c._id}/mine`).expect(200)).body.data).toMatchObject({ eligible: false, review: null });
    expect((await lo.put(`/course-reviews/${c._id}/mine`, { rating: 5 }).expect(403)).body.error.code).toBe("NOT_FINISHED");
    await la.put(`/course-reviews/${c._id}/mine`, { rating: 6 }).expect(400);
    await la.put(`/course-reviews/${c._id}/mine`, { rating: 5, comment: "Clear and well paced" }).expect(201);
    await (await signIn("b@example.com")).put(`/course-reviews/${c._id}/mine`, { rating: 4 }).expect(201);
    const changed = (await la.put(`/course-reviews/${c._id}/mine`, { rating: 3, comment: "Good but short" }).expect(200)).body.data;
    expect(changed.rating).toEqual({ average: 3.5, count: 2 });
    // Public: the average and count only.
    const pub = (await request(app).get(`/api/v1/catalog/courses/${c._id}`).expect(200)).body.data;
    expect(JSON.stringify(pub)).toContain('"rating":{"average":3.5,"count":2}');
    expect(JSON.stringify(pub)).not.toContain("Good but short");
    // Comments: the Tutor and the Admins only.
    await la.get(`/course-reviews/${c._id}`).expect(403);
    const forTutor = (await (await signIn("tutor@example.com")).get(`/course-reviews/${c._id}`).expect(200)).body.data;
    expect(forTutor).toMatchObject({ average: 3.5, count: 2, distribution: [0, 0, 1, 1, 0] });
    expect(forTutor.items.map((r) => r.comment)).toContain("Good but short");
    await (await signIn("admin@example.com")).get(`/course-reviews/${c._id}`).expect(200);
    await (await signIn("tutor@example.com")).put(`/course-reviews/${c._id}/mine`, { rating: 5 }).expect(403);
    expect(await Report.countDocuments()).toBe(0);
  });
});
