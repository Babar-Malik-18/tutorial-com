import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { AccountAppeal, Appeal, AuthToken, Content, Enrollment, ModerationCase, Notification, Report, User } from "../src/models/index.js";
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
    del: (p, b) => agent.delete(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}),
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
  it("a Checker takes at most 5 items; each warning is a point: Warning, Critical, Serious, then suspension at 4", async () => {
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

    // A course counts one per lesson, up to the whole limit (owner's decision, 2026-12-15): 5+ lessons fills a Checker.
    const lessons = (n) => [{ id: "s1", title: "S", lessons: [...Array(n)].map((_, i) => ({ id: `l${i}`, title: `L${i}` })) }];
    const big = await Content.create({ type: "Course", ownerId: tutor._id, tutorId: "t-one", title: "Big course", status: "Submitted", sections: lessons(7) });
    const small = await Content.create({ type: "Course", ownerId: tutor._id, tutorId: "t-one", title: "Small course", status: "Submitted", sections: lessons(3) });
    const solo = await makeUser("solo@example.com", ["checker"]);
    const tooBig = await admin.post(`/reviews/${big._id}/assign`, { checkerId: String(free._id) }).expect(409); // free has 1 video: 1 + 5 > 5
    expect(tooBig.body.error.message).toMatch(/7 lessons and needs 5 of 5/);
    await admin.post(`/reviews/${big._id}/assign`, { checkerId: String(solo._id) }).expect(200);
    const soloRow = (await admin.get("/reviews/checkers").expect(200)).body.data.items.find((c) => c.name === "solo");
    expect(soloRow).toMatchObject({ load: 5, courses: 1, videos: 0, courseFull: true, available: false });
    expect((await admin.post(`/reviews/${small._id}/assign`, { checkerId: String(solo._id) }).expect(409)).body.error.message).toMatch(/solo is reviewing a course/);
    await admin.post(`/reviews/${small._id}/assign`, { checkerId: String(free._id) }).expect(200); // 1 + 3 fits
    expect((await admin.get("/team/checkers").expect(200)).body.data.items.find((c) => c.name === "free")).toMatchObject({ load: 4, videos: 1, courses: 1, courseFull: false });

    await admin.post(`/team/checkers/${busy._id}/warnings`, { reason: "short" }).expect(400);
    const give = (why) => admin.post(`/team/checkers/${busy._id}/warnings`, { reason: why });
    expect((await give("Missed the review deadline").expect(201)).body.data).toMatchObject({ warnings: 1, warningStage: "warning", suspended: false });
    expect((await give("Approved content with copied lessons").expect(201)).body.data).toMatchObject({ warnings: 2, warningStage: "critical" });
    expect((await give("Ignored the review criteria again").expect(201)).body.data).toMatchObject({ warnings: 3, warningStage: "serious" });
    expect(await Notification.exists({ userId: busy._id, title: /serious warning/ })).toBeTruthy();
    const busyAgent = await signIn("busy@example.com");
    expect((await busyAgent.get("/team/warnings/mine").expect(200)).body.data.items.map((w) => w.level)).toEqual(["serious", "critical", "warning"]);
    // The 4th warning suspends the Checker: signed out, and their reviews go back to Submitted.
    expect((await give("Shared a Tutor's private files").expect(201)).body.data).toMatchObject({ warnings: 4, warningStage: "suspended", suspended: true });
    await busyAgent.get("/team/warnings/mine").expect(401);
    expect(await Content.countDocuments({ checkerId: busy._id, status: "WithChecker" })).toBe(0);
    expect(await Notification.exists({ userId: adminUser._id, title: /suspended after 4 warnings/ })).toBeTruthy();
    await give("One more for good measure").expect(409);
    let member = (await admin.get("/admin/staff").expect(200)).body.data.staff.find((m) => m.email === "busy@example.com");
    expect(member.suspendedAt).toBeTruthy();
    expect(member.stats).toMatchObject({ warnings: 4, warningStage: "suspended", warningSuspended: true });
    await admin.post(`/admin/staff/${busy._id}/restore`).expect(409); // remove a warning first
    // Removing one warning lowers the stage to Serious and lifts the suspension.
    const items4 = (await admin.get(`/admin/staff/${busy._id}/warnings`).expect(200)).body.data.items;
    await admin.post(`/admin/staff/${busy._id}/warnings/${items4[0].id}/remove`, { reason: "x" }).expect(400);
    member = (await admin.post(`/admin/staff/${busy._id}/warnings/${items4[0].id}/remove`, { reason: "The last report was a mistake" }).expect(200)).body.data.member;
    expect(member.suspendedAt).toBeNull();
    expect(member.stats).toMatchObject({ warnings: 3, warningStage: "serious", warningSuspended: false });
    await admin.post(`/admin/staff/${busy._id}/warnings/${items4[0].id}/remove`, { reason: "The last report was a mistake" }).expect(409);
    await signIn("busy@example.com");
    expect((await admin.get("/team/checkers").expect(200)).body.data.items.find((c) => c.name === "busy")).toMatchObject({ warnings: 3, warningStage: "serious" });
    await admin.post(`/admin/staff/${busy._id}/warnings/clear`, { reason: "Talked it through; workload was too high" }).expect(200);
    expect((await admin.get("/team/checkers").expect(200)).body.data.items.find((c) => c.name === "busy")).toMatchObject({ warnings: 0, warningStage: "none" });
  });
});

describe("reports", () => {
  it("Admins see an item at 5 reports, may ask a Checker, then allow it, warn the Tutor or remove it with a reason", async () => {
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
    for (const a of agents.slice(1, 4)) await a.post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0); // 4 is under 5
    await agents[4].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    await agents[5].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(201);
    const list = (await admin.get("/moderation/cases").expect(200)).body.data;
    expect(list.thresholds).toEqual({ serious: 100, critical: 50, warning: 5 });
    expect(list.counts).toEqual({ warning: 1, critical: 0, serious: 0 });
    const [item] = list.items;
    expect(item).toMatchObject({ pending: 6, total: 6, level: "warning", reasons: { spam: 5, wrong: 1 }, forwardedTo: null, opinion: null });
    expect(await Notification.exists({ title: /^Warning: .* reported 5 times/ })).toBeTruthy();
    const detail = (await admin.get(`/moderation/cases/${item.id}`).expect(200)).body.data;
    expect(detail.reports.find((r) => r.reason === "wrong")).toMatchObject({ lessonTitle: "Two", details: "Lesson two is outdated" });
    expect(detail.reports[0].userId).toBeUndefined(); // reporters stay anonymous
    await admin.post(`/moderation/cases/${item.id}/allow`, { reason: "Checked: content is accurate" }).expect(200);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items).toHaveLength(0);
    // Reported again: back in the Warning list. The Admin asks a Content Checker for an opinion first.
    for (const a of agents.slice(6, 13)) await a.post("/reports", { contentId: String(c._id), reason: "dangerous" }).expect(201);
    const [again] = (await admin.get("/moderation/cases").expect(200)).body.data.items;
    expect(again).toMatchObject({ pending: 7, total: 13, level: "warning" });
    const checker = await makeUser("checker@example.com", ["checker"]);
    await admin.post(`/moderation/cases/${item.id}/forward`, { checkerId: String(tutor._id) }).expect(400);
    const fwd = (await admin.post(`/moderation/cases/${item.id}/forward`, { checkerId: String(checker._id), note: "Is lesson two unsafe?" }).expect(200)).body.data;
    expect(fwd.forwardedTo).toMatchObject({ id: String(checker._id), name: "checker" });
    const checkerAgent = await signIn("checker@example.com");
    await tutorAgent.get("/reports/assigned").expect(403);
    const assigned = (await checkerAgent.get("/reports/assigned").expect(200)).body.data.items;
    expect(assigned).toHaveLength(1);
    expect(assigned[0]).toMatchObject({ title: c.title, forwardNote: "Is lesson two unsafe?" });
    expect(assigned[0].reports).toHaveLength(7);
    await checkerAgent.post(`/reports/assigned/${item.id}/opinion`, { recommendation: "ban", note: "Needs a safety note" }).expect(400);
    await checkerAgent.post(`/reports/assigned/${item.id}/opinion`, { recommendation: "warn", note: "Needs a safety note, not removal" }).expect(200);
    expect((await admin.get("/moderation/cases").expect(200)).body.data.items[0].opinion).toMatchObject({ recommendation: "warn", note: "Needs a safety note, not removal" });
    expect(await Notification.exists({ title: /recommends: warn the Tutor/ })).toBeTruthy();
    await admin.post(`/moderation/cases/${item.id}/warn`, { reason: "short" }).expect(400);
    await admin.post(`/moderation/cases/${item.id}/warn`, { reason: "Add a safety note to lesson two" }).expect(200);
    expect(await Notification.exists({ userId: tutor._id, title: /Warning about/ })).toBeTruthy();
    expect(await Content.findById(c._id)).toMatchObject({ status: "Published" });
    expect(await ModerationCase.findById(item.id)).toMatchObject({ warned: 1, lastAction: "warned", pending: 0, checkerId: null, opinion: null });
    expect((await checkerAgent.get("/reports/assigned").expect(200)).body.data.items).toHaveLength(0);
    await admin.post(`/moderation/cases/${item.id}/remove`, { reason: "Copied from another course" }).expect(200);
    expect(await Content.findById(c._id)).toMatchObject({ status: "Removed", removalReason: "Copied from another course" });
    await agents[13].post("/reports", { contentId: String(c._id), reason: "spam" }).expect(404); // no longer public
  });

  it("lists items by count: 5+ Warning, 50+ Critical, 100+ Serious", async () => {
    await makeUser("admin@example.com", ["admin"]);
    const tutor = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const [a, b, d] = await Promise.all(["A", "B", "D"].map((t) => course(tutor, { title: t })));
    await ModerationCase.create({ contentId: a._id, total: 8, pending: 8 });
    await ModerationCase.create({ contentId: b._id, total: 120, pending: 100 });
    await ModerationCase.create({ contentId: d._id, total: 60, pending: 50 });
    const admin = await signIn("admin@example.com");
    const data = (await admin.get("/moderation/cases").expect(200)).body.data;
    expect(data.items.map((i) => [i.title, i.level])).toEqual([["B", "serious"], ["D", "critical"], ["A", "warning"]]);
    expect(data.counts).toEqual({ warning: 1, critical: 1, serious: 1 });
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
    const admin = await signIn("admin@example.com");
    const forAdmin = (await admin.get(`/course-reviews/${c._id}`).expect(200)).body.data;
    await (await signIn("tutor@example.com")).put(`/course-reviews/${c._id}/mine`, { rating: 5 }).expect(403);
    expect(await Report.countDocuments()).toBe(0);
    // The Admin deletes a comment with a reason: the rating still counts and the learner is told.
    const withComment = forAdmin.items.find((r) => r.comment === "Good but short");
    await (await signIn("tutor@example.com")).del(`/course-reviews/${c._id}/comments/${withComment.id}`, { reason: "Off topic" }).expect(403);
    await admin.del(`/course-reviews/${c._id}/comments/${withComment.id}`, { reason: "no" }).expect(400);
    await admin.del(`/course-reviews/${c._id}/comments/${withComment.id}`, { reason: "Contains a personal phone number" }).expect(200);
    await admin.del(`/course-reviews/${c._id}/comments/${withComment.id}`, { reason: "Contains a personal phone number" }).expect(404);
    const after = (await admin.get(`/course-reviews/${c._id}`).expect(200)).body.data;
    expect(after).toMatchObject({ average: 3.5, count: 2 });
    expect(after.items.find((r) => r.id === withComment.id)).toMatchObject({ rating: 3, comment: "", commentRemoved: true });
    expect(await Notification.exists({ userId: a._id, title: /removed your comment/ })).toBeTruthy();
    // Rankings and the Tutor's learners (the Admin's "followers" sort).
    const ranks = (await admin.get("/admin/rankings").expect(200)).body.data;
    expect(ranks.courses[0]).toMatchObject({ rank: 1, title: "JS Basics", average: 3.5, ratings: 2 });
    expect(ranks.tutors[0]).toMatchObject({ rank: 1, name: "tutor", courses: 1, ratings: 2, average: 3.5 });
    await la.get("/admin/rankings").expect(403);
    const users = (await admin.get("/admin/users").expect(200)).body.data.users;
    expect(users.find((u) => u.email === "tutor@example.com")).toMatchObject({ learners: 3, courses: 1 });
  });
});

describe("removing a Tutor's account (owner's request, 2026-12-28)", () => {
  const login = (email) => request(app).post("/api/v1/auth/login").send({ email, password: PASSWORD });
  const appeal = (body) => request(app).post("/api/v1/auth/account-appeal").send(body);
  async function removedTutor() {
    const adminUser = await makeUser("admin@example.com", ["admin"]);
    const checkerUser = await makeUser("checker@example.com", ["checker"]);
    const tutorUser = await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const make = (title, extra) => course(tutorUser, { title, ...extra });
    await make("Live course");
    await make("With a checker", { status: "WithChecker", checkerId: checkerUser._id });
    await make("Waiting for the Admin", { status: "AwaitingAdmin", recommendation: "Approve" });
    await make("My draft", { status: "Draft" });
    await make("Removed before", { status: "Removed", previousStatus: "Published", removedAt: new Date(Date.now() - DAY), removedBy: adminUser._id, removalReason: "Copied from elsewhere" });
    const tutor = await signIn("tutor@example.com");
    const admin = await signIn("admin@example.com");
    const statuses = async () => Object.fromEntries((await Content.find()).map((c) => [c.title, c.status]));
    return { admin, tutor, tutorUser, statuses, id: String(tutorUser._id) };
  }

  it("closes the account, takes the content down, and an accepted appeal brings both back", async () => {
    const { admin, tutor, tutorUser, statuses, id } = await removedTutor();
    await tutor.post(`/admin/users/${id}/remove`, { reason: "Trying my luck" }).expect(403);
    await admin.post(`/admin/users/${id}/remove`, { reason: "no" }).expect(400);
    const student = await makeUser("student@example.com", ["student"]);
    await admin.post(`/admin/users/${student._id}/remove`, { reason: "Not a Tutor account" }).expect(409);
    const done = (await admin.post(`/admin/users/${id}/remove`, { reason: "Repeated copyright problems" }).expect(200)).body.data.user;
    expect(done.accountRemovedAt).toBeTruthy();
    await admin.post(`/admin/users/${id}/remove`, { reason: "Repeated copyright problems" }).expect(409);
    expect(await statuses()).toEqual({ "Live course": "Removed", "With a checker": "Removed", "Waiting for the Admin": "Removed", "My draft": "Draft", "Removed before": "Removed" });
    expect((await request(app).get("/api/v1/catalog/courses")).body.data.items).toHaveLength(0);
    await request(app).get("/api/v1/catalog/tutors/t-one").expect(404);
    await tutor.get("/content").expect(401); // signed out everywhere

    // A wrong password learns nothing; the right one gets the reason and the appeal form.
    expect((await request(app).post("/api/v1/auth/login").send({ email: "tutor@example.com", password: "Wrong#Pass123" }).expect(401)).body.error.details).toBeUndefined();
    const refused = await login("tutor@example.com").expect(403);
    expect(cookieValue(refused, "access")).toBeUndefined();
    expect(refused.body.error).toMatchObject({ code: "ACCOUNT_REMOVED", details: { reason: "Repeated copyright problems", canAppeal: true, items: [] } });
    const { token } = refused.body.error.details;
    await appeal({ token, message: "Too short" }).expect(400);
    await appeal({ token: "made-up", message: "Please give my account back to me." }).expect(400);
    const sent = (await appeal({ token, message: "The lessons are my own work, here is proof." }).expect(201)).body.data;
    expect(sent).toMatchObject({ canAppeal: false, items: [{ number: 1, status: "Pending" }] });
    await appeal({ token, message: "The lessons are my own work, here is proof." }).expect(400); // works once
    const again = (await login("tutor@example.com").expect(403)).body.error.details;
    await appeal({ token: again.token, message: "The lessons are my own work, here is proof." }).expect(409); // still waiting

    const [item] = (await admin.get("/moderation/appeals").expect(200)).body.data.items;
    expect(item).toMatchObject({ kind: "account", title: "tutor", contentCount: 3, number: 1, removalReason: "Repeated copyright problems" });
    await admin.post(`/moderation/account-appeals/${item.id}/decide`, { decision: "Restore", reason: "The proof is convincing." }).expect(200);
    await admin.post(`/moderation/account-appeals/${item.id}/decide`, { decision: "Reject", reason: "Changed my mind on it." }).expect(409);
    // Everything is as it was: a review that was in progress waits to be forwarded again, and the older removal stands.
    expect(await statuses()).toEqual({ "Live course": "Published", "With a checker": "Submitted", "Waiting for the Admin": "AwaitingAdmin", "My draft": "Draft", "Removed before": "Removed" });
    await login("tutor@example.com").expect(200);
    await request(app).get("/api/v1/catalog/tutors/t-one").expect(200);
    expect(await Notification.exists({ userId: tutorUser._id, title: /your account and content are back/ })).toBeTruthy();
  });

  it("keeps a suspension from before the removal when the account is restored", async () => {
    const { admin, statuses, id } = await removedTutor();
    await admin.post(`/admin/users/${id}/suspend`, { reason: "Abusive messages" }).expect(200);
    await admin.post(`/admin/users/${id}/remove`, { reason: "Repeated copyright problems" }).expect(200);
    const { token } = (await login("tutor@example.com").expect(403)).body.error.details;
    await appeal({ token, message: "The lessons are my own work, here is proof." }).expect(201);
    const [item] = (await admin.get("/moderation/appeals").expect(200)).body.data.items;
    expect(item).toMatchObject({ suspendedBefore: true, removalReason: "Repeated copyright problems" });
    await admin.post(`/moderation/account-appeals/${item.id}/decide`, { decision: "Restore", reason: "The proof is convincing." }).expect(200);
    expect((await statuses())["Live course"]).toBe("Published");
    expect((await login("tutor@example.com").expect(403)).body.error.code).toBe("ACCOUNT_SUSPENDED"); // a separate decision
    expect(await User.findById(id)).toMatchObject({ suspendReason: "Abusive messages", accountRemovedAt: null });
    expect(await Notification.exists({ body: /still suspended from before: Abusive messages/ })).toBeTruthy();
    await admin.post(`/admin/users/${id}/reactivate`).expect(200);
    await login("tutor@example.com").expect(200);
  });

  it("a click on an outdated screen changes nothing: restoring and lifting a suspension are separate (two Admins)", async () => {
    const { admin, statuses, id } = await removedTutor();
    const user = () => User.findById(id);
    await admin.post(`/admin/users/${id}/suspend`, { reason: "$suspendedAt is plain text" }).expect(200);
    const both = await Promise.all([1, 2].map(() => admin.post(`/admin/users/${id}/remove`, { reason: "$name copied it all" })));
    expect(both.map((r) => r.status).toSorted()).toEqual([200, 409]);
    expect(await user()).toMatchObject({ suspendReason: "$name copied it all", suspendedBefore: { reason: "$suspendedAt is plain text" }, sessionVersion: expect.any(Number) });
    await admin.post(`/admin/users/${id}/reactivate`).expect(409); // it is removed, not only suspended
    const restores = await Promise.all([1, 2].map(() => admin.post(`/admin/users/${id}/reactivate`, { removed: true })));
    expect(restores.map((r) => r.status).toSorted()).toEqual([200, 409]);
    expect(await user()).toMatchObject({ accountRemovedAt: null, suspendReason: "$suspendedAt is plain text" }); // the second click did not lift it
    expect((await user()).suspendedAt).toBeTruthy();
    expect((await statuses())["Live course"]).toBe("Published");
  });

  it("allows a second appeal 30 days after a rejection, never a third, and the Admin can always reopen", async () => {
    const { admin, statuses, id } = await removedTutor();
    await admin.post(`/admin/users/${id}/remove`, { reason: "Repeated copyright problems" }).expect(200);
    const details = async () => (await login("tutor@example.com").expect(403)).body.error.details;
    const send = async () => appeal({ token: (await details()).token, message: "Please look at this again, it is my own work." });
    const reject = async () => {
      const [item] = (await admin.get("/moderation/appeals").expect(200)).body.data.items;
      await admin.post(`/moderation/account-appeals/${item.id}/decide`, { decision: "Reject", reason: "The copied parts are still there." }).expect(200);
    };
    expect((await send()).status).toBe(201);
    await reject();
    expect(await details()).toMatchObject({ canAppeal: false, items: [{ status: "Rejected", decisionReason: "The copied parts are still there." }] });
    expect((await send()).status).toBe(409);
    await AccountAppeal.updateMany({}, { decidedAt: new Date(Date.now() - 31 * DAY) });
    expect((await send()).status).toBe(201);
    await reject();
    await AccountAppeal.updateMany({}, { decidedAt: new Date(Date.now() - 60 * DAY) });
    expect(await details()).toMatchObject({ canAppeal: false, why: "You have used both appeals for this removal." });
    await admin.post(`/admin/users/${id}/reactivate`, { removed: true }).expect(200);
    expect((await statuses())["Live course"]).toBe("Published");
    await login("tutor@example.com").expect(200);
  });
});
