import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Appeal, Content, Enrollment, ModerationCase, Notification, Report, User } from "../src/models/index.js";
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
  it("Admins and Checkers can't change their own password or email; they ask the super admin, who answers", async () => {
    const bossUser = await makeUser("boss@example.com", ["admin"], { superAdmin: true });
    const adminUser = await makeUser("admin@example.com", ["admin"]);
    await makeUser("checker@example.com", ["checker"]);
    await makeUser("student@example.com", ["student"]);
    const admin = await signIn("admin@example.com");
    const checker = await signIn("checker@example.com");
    for (const who of [admin, checker]) {
      expect((await who.post("/auth/change-password/code", { currentPassword: PASSWORD }).expect(403)).body.error.message).toMatch(/super admin/);
      await who.post("/auth/change-email", { newEmail: "new@example.com", password: PASSWORD }).expect(403);
    }
    // Students and the super admin keep the self-service flow (with the emailed code).
    await (await signIn("student@example.com")).post("/auth/change-password/code", { currentPassword: PASSWORD }).expect(200);
    await (await signIn("boss@example.com")).post("/auth/change-password/code", { currentPassword: PASSWORD }).expect(200);
    // A forgotten staff password: no reset link, a note to ask the super admin instead.
    mailer.outbox.length = 0;
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "admin@example.com" }).expect(200);
    expect(mailer.outbox.at(-1)).toMatchObject({ kind: "notification", title: expect.stringMatching(/super admin/) });

    // Requests: Checkers can't ask for more Checkers; one pending request of a kind at a time.
    await checker.post("/team/requests", { kind: "checkers", count: 2, message: "We need more help here" }).expect(403);
    const asked = (await admin.post("/team/requests", { kind: "checkers", count: 2, message: "Queue is growing every week" }).expect(201)).body.data.request;
    await admin.post("/team/requests", { kind: "checkers", count: 1, message: "Queue is growing every week" }).expect(409);
    await checker.post("/team/requests", { kind: "email", newEmail: "c2@example.com", message: "My old inbox was closed" }).expect(201);
    expect(await Notification.countDocuments({ userId: bossUser._id })).toBeGreaterThanOrEqual(2);
    const boss = await signIn("boss@example.com");
    const list = (await boss.get("/admin/staff/requests").expect(200)).body.data.items;
    expect(list).toHaveLength(2);
    await admin.get("/admin/staff/requests").expect(403);
    await boss.post(`/admin/staff/requests/${asked.id}/decide`, { status: "Declined", response: "no" }).expect(400); // a reason is needed
    await boss.post(`/admin/staff/requests/${asked.id}/decide`, { status: "Declined", response: "Budget is closed this month" }).expect(200);
    await boss.post(`/admin/staff/requests/${asked.id}/decide`, { status: "Done", response: "" }).expect(409);
    expect((await admin.get("/team/requests/mine").expect(200)).body.data.items[0]).toMatchObject({ status: "Declined", response: "Budget is closed this month" });
    // The super admin changes a staff email; that person is signed out.
    await boss.patch(`/admin/staff/${adminUser._id}`, { email: "admin2@example.com" }).expect(200);
    await admin.get("/auth/me").expect(401);
    expect(await User.findById(adminUser._id)).toMatchObject({ email: "admin2@example.com" });
  });
});

describe("Checkers: workload limit and warnings", () => {
  it("a Checker takes at most 5 items; an Admin warns but can't suspend; 3 warnings go to the super admin", async () => {
    const bossUser = await makeUser("boss@example.com", ["admin"], { superAdmin: true });
    await makeUser("admin@example.com", ["admin"]);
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

    // Admins can't suspend a Checker; they warn, with a reason the Checker can read.
    await admin.post(`/admin/users/${busy._id}/suspend`, { reason: "Slow reviews lately" }).expect(403);
    await admin.post(`/team/checkers/${busy._id}/warnings`, { reason: "short" }).expect(400);
    for (const n of [1, 2, 3]) {
      const res = await admin.post(`/team/checkers/${busy._id}/warnings`, { reason: `Missed the review deadline (${n})` }).expect(201);
      expect(res.body.data).toMatchObject({ warnings: n, needsDecision: n >= 3 });
    }
    expect(await Notification.exists({ userId: bossUser._id, title: /3 warnings/ })).toBeTruthy();
    const mine = (await (await signIn("busy@example.com")).get("/team/warnings/mine").expect(200)).body.data.items;
    expect(mine).toHaveLength(3);
    expect(mine[0].reason).toMatch(/deadline/);
    const boss = await signIn("boss@example.com");
    expect((await boss.get("/admin/staff").expect(200)).body.data.staff.find((m) => m.email === "busy@example.com").stats).toMatchObject({ warnings: 3, needsDecision: true });
    await boss.post(`/admin/staff/${busy._id}/warnings/clear`, { reason: "Talked it through; workload was too high" }).expect(200);
    expect((await admin.get("/team/checkers").expect(200)).body.data.items.find((c) => c.name === "busy").warnings).toBe(0);
  });
});

describe("reports", () => {
  it("Admins see an item after more than 5 reports, then allow it or remove it with a reason", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const c = await course(tutor);
    const tutorAgent = await signIn("tutor@example.com");
    await tutorAgent.post("/reports", { contentId: String(c._id), reason: "spam" }).expect(400); // own content
    const learners = await Promise.all([...Array(7)].map((_, i) => makeUser(`l${i}@example.com`, ["student"])));
    const agents = await Promise.all(learners.map((u) => signIn(u.email)));
    await agents[0].post("/reports", { contentId: String(c._id), lessonId: "nope", reason: "spam" }).expect(400);
    await agents[0].post("/reports", { contentId: String(c._id), lessonId: "l-2", reason: "wrong", details: "Lesson two is outdated" }).expect(201);
    await agents[0].post("/reports", { contentId: String(c._id), lessonId: "l-2", reason: "spam" }).expect(409); // once per lesson
    const admin = await signIn("admin@example.com");
    for (const a of agents.slice(1, 5)) await a.post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0); // 5 is not more than 5
    await agents[5].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    const [item] = (await admin.get("/moderation/cases").expect(200)).body.data.items;
    expect(item).toMatchObject({ pending: 6, total: 6, reasons: { spam: 5, wrong: 1 } });
    const detail = (await admin.get(`/moderation/cases/${item.id}`).expect(200)).body.data;
    expect(detail.reports.find((r) => r.reason === "wrong")).toMatchObject({ lessonTitle: "Two", details: "Lesson two is outdated" });
    expect(detail.reports[0].userId).toBeUndefined(); // reporters stay anonymous
    await admin.post(`/moderation/cases/${item.id}/allow`, { reason: "Checked: content is accurate" }).expect(200);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0);
    await admin.post(`/moderation/cases/${item.id}/remove`, { reason: "Copied from another course" }).expect(200);
    expect(await Content.findById(c._id)).toMatchObject({ status: "Removed", removalReason: "Copied from another course" });
    await agents[6].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(404); // no longer public
  });

  it("the super admin sees items over 50 reports per 50-report band, forwards or skips, and can't skip over 1000", async () => {
    await makeUser("boss@example.com", ["admin"], { superAdmin: true });
    const adminUser = await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const c = await course(tutor);
    const m = await ModerationCase.create({ contentId: c._id, total: 50, pending: 50 });
    const boss = await signIn("boss@example.com");
    const admin = await signIn("admin@example.com");
    expect((await boss.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0); // 50 is not more than 50
    await ModerationCase.updateOne({ _id: m._id }, { total: 51 });
    expect((await boss.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(1);
    await boss.post(`/moderation/cases/${m._id}/allow`, { reason: "The super admin tries to decide" }).expect(403);
    await boss.post(`/moderation/cases/${m._id}/skip`).expect(200);
    expect((await boss.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0);
    // The Admin clears it; at more than 100 it is back on the super admin's dashboard.
    await admin.post(`/moderation/cases/${m._id}/allow`, { reason: "Reviewed: no problem found" }).expect(200);
    await ModerationCase.updateOne({ _id: m._id }, { total: 101, pending: 2 });
    expect((await boss.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(1);
    expect((await boss.get("/moderation/admins").expect(200)).body.data.items.map((a) => a.name)).toEqual(["admin"]);
    await boss.post(`/moderation/cases/${m._id}/forward`, { adminId: String(adminUser._id) }).expect(200);
    const [forwarded] = (await admin.get("/moderation/cases").expect(200)).body.data.items; // only 2 pending, but forwarded
    expect(forwarded).toMatchObject({ priority: true, assignedAdmin: { name: "admin" } });
    // Over 1000: always on the super admin's dashboard; skipping is refused.
    await ModerationCase.updateOne({ _id: m._id }, { total: 1001 });
    expect((await boss.get("/moderation/cases").expect(200)).body.data.items[0]).toMatchObject({ cannotSkip: true });
    expect((await boss.post(`/moderation/cases/${m._id}/skip`).expect(409)).body.error.code).toBe("CANNOT_SKIP");
  });
});

describe("appeals", () => {
  it("a Tutor appeals an Admin's removal at most twice: within 30 days, then 30 days after a rejection", async () => {
    await makeUser("boss@example.com", ["admin"], { superAdmin: true });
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
    // The super admin forwards or skips; only an Admin decides.
    const boss = await signIn("boss@example.com");
    expect((await boss.get("/moderation/appeals").expect(200)).body.data.items).toHaveLength(1);
    await boss.post(`/moderation/appeals/${first.id}/decide`, { decision: "Restore", reason: "The super admin tries to decide" }).expect(403);
    await boss.post(`/moderation/appeals/${first.id}/forward`, { adminId: String(adminUser._id) }).expect(200);
    expect((await boss.get("/moderation/appeals").expect(200)).body.data.items).toHaveLength(0);
    expect((await admin.get("/moderation/appeals").expect(200)).body.data.items[0]).toMatchObject({ priority: true });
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
