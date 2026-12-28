import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Content, Notification, TutorApplication, User } from "../src/models/index.js";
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
const makeUser = async (email, roles, extra = {}) => User.create({ name: email.split("@")[0], email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles, ...extra });
async function signIn(email) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  const csrf = cookieValue(res, "csrf");
  const call = (method, path, body) => {
    const r = agent[method](`/api/v1${path}`).set("x-csrf-token", csrf);
    return body === undefined ? r : r.send(body);
  };
  return { id: res.body.data.user.id, get: (p) => agent.get(`/api/v1${p}`), post: (p, b) => call("post", p, b ?? {}), put: (p, b) => call("put", p, b), del: (p, b) => call("delete", p, b) };
}

const video = { type: "Video", title: "Closures in JavaScript", description: "How closures capture variables, with examples.", categoryId: "javascript" };
const course = { type: "Course", title: "Express 5 APIs", description: "Routing, validation and error handling.", categoryId: "javascript", level: "Beginner", priceMinor: 1999, sections: [{ title: "Intro", lessons: [{ title: "Welcome" }] }] };

async function world() {
  await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
  await makeUser("tutor2@example.com", ["student", "tutor"], { tutorId: "t-two" });
  await makeUser("admin@example.com", ["student", "admin"]);
  await makeUser("checker@example.com", ["student", "checker"]);
  await makeUser("checker2@example.com", ["student", "checker"]);
  await makeUser("student@example.com", ["student"]);
  return { tutor: await signIn("tutor@example.com"), tutor2: await signIn("tutor2@example.com"), admin: await signIn("admin@example.com"), checker: await signIn("checker@example.com"), checker2: await signIn("checker2@example.com"), student: await signIn("student@example.com") };
}
const submit = async (w, body = video) => (await w.tutor.post("/content", { ...(await fill(w.tutor, body)), submit: true }).expect(201)).body.data;

describe("content management (M3-FE-1, 6, 8, 9, 10)", () => {
  it("only Tutors can create content, and drafts may be incomplete", async () => {
    const w = await world();
    await w.student.post("/content", { ...video }).expect(403);
    const draft = (await w.tutor.post("/content", { type: "Video", title: "x" }).expect(201)).body.data;
    expect(draft).toMatchObject({ status: "Draft", tutorId: "t-one" });
    await w.tutor.post("/content", { type: "Video", title: "" }).expect(400);
  });

  it("submitting needs complete valid metadata and notifies the admin", async () => {
    const w = await world();
    const bad = await w.tutor.post("/content", { type: "Course", title: "abc", submit: true }).expect(400);
    expect(Object.keys(bad.body.error.details)).toEqual(expect.arrayContaining(["title", "description", "categoryId", "level", "sections"]));
    await w.tutor.post("/content", { ...video, file: null, submit: true }).expect(400);
    const sub = await submit(w, course);
    expect(sub).toMatchObject({ status: "Submitted", priceMinor: 1999 });
    const admin = await User.findOne({ email: "admin@example.com" });
    expect(await Notification.countDocuments({ userId: admin._id, category: "content" })).toBe(1);
  });

  it("scopes listing and reading by role and ownership (NFR-13)", async () => {
    const w = await world();
    const mine = await submit(w);
    expect((await w.tutor.get("/content").expect(200)).body.data.items).toHaveLength(1);
    expect((await w.tutor2.get("/content").expect(200)).body.data.items).toHaveLength(0);
    expect((await w.admin.get("/content").expect(200)).body.data.items).toHaveLength(1);
    expect((await w.checker.get("/content").expect(200)).body.data.items).toHaveLength(0);
    await w.tutor2.get(`/content/${mine.id}`).expect(403);
    await w.student.get(`/content/${mine.id}`).expect(403);
    await w.tutor.get(`/content/${mine.id}`).expect(200);
    await w.tutor.get("/content/nope").expect(404);
  });

  it("only the owner can edit drafts and returned content; submitted content is locked", async () => {
    const w = await world();
    const draft = (await w.tutor.post("/content", video).expect(201)).body.data;
    await w.tutor2.put(`/content/${draft.id}`, video).expect(403);
    await w.tutor.put(`/content/${draft.id}`, { ...video, title: "Closures, revised" }).expect(200);
    await w.tutor.put(`/content/${draft.id}`, { ...(await fill(w.tutor, video)), title: "Closures, revised", submit: true }).expect(200);
    const locked = await w.tutor.put(`/content/${draft.id}`, { ...video, title: "Sneaky edit" }).expect(403);
    expect(locked.body.error.code).toBe("FORBIDDEN");
  });

  it("deletes drafts, blocks removal under review, and requires a reason for admin removal", async () => {
    const w = await world();
    const draft = (await w.tutor.post("/content", video).expect(201)).body.data;
    await w.tutor2.del(`/content/${draft.id}`).expect(403);
    await w.tutor.del(`/content/${draft.id}`).expect(200);
    expect(await Content.countDocuments()).toBe(0);
    const sub = await submit(w);
    expect((await w.tutor.del(`/content/${sub.id}`).expect(409)).body.error.code).toBe("INVALID_STATE");
    await w.admin.del(`/content/${sub.id}`, { reason: "short" }).expect(400);
    await w.admin.del(`/content/${sub.id}`, { reason: "Violates content guidelines." }).expect(200);
    const removed = (await w.admin.get(`/content/${sub.id}`)).body.data;
    expect(removed).toMatchObject({ status: "Removed", previousStatus: "Submitted", removalReason: "Violates content guidelines." });
    const tutor = await User.findOne({ email: "tutor@example.com" });
    expect(await Notification.countDocuments({ userId: tutor._id, title: /removed by an administrator/ })).toBe(1);
  });
});

describe("review workflow (M3-FE-2…5, D3)", () => {
  it("runs submit → forward → recommend → publish with the right actors", async () => {
    const w = await world();
    const sub = await submit(w);
    await w.tutor.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(403);
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.tutor.id }).expect(400); // not a checker
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(409); // already forwarded
    expect((await w.checker.get("/content").expect(200)).body.data.items).toHaveLength(1);
    await w.checker2.get(`/content/${sub.id}`).expect(403);
    await w.checker2.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Looks good to me." }).expect(403);
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "" }).expect(400);
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear throughout." }).expect(200);
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Reject", comments: "Changed my mind later." }).expect(409);
    await w.checker.post(`/reviews/${sub.id}/decision`, { decision: "Publish" }).expect(403); // the checker never decides
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish", note: "Welcome." }).expect(200);
    const done = (await w.tutor.get(`/content/${sub.id}`).expect(200)).body.data;
    expect(done).toMatchObject({ status: "Published", recommendation: "Approve", adminNote: "Welcome." });
    await w.tutor.put(`/content/${sub.id}`, { ...video, title: "Edit after publish" }).expect(403); // re-review policy not approved
    const tutor = await User.findOne({ email: "tutor@example.com" });
    expect((await Notification.find({ userId: tutor._id })).map((n) => n.title)).toEqual(expect.arrayContaining([expect.stringMatching(/published/), expect.stringMatching(/now with a Content Checker/)]));
  });

  it("tells each person what happened, with a link they can open, and the quick check notices it (M9-FE-3)", async () => {
    const w = await world();
    const pulse = async (who) => (await who.get("/notifications/pulse").expect(200)).body.data;
    const newest = async (who) => (await who.get("/notifications").expect(200)).body.data.items[0];
    const before = await pulse(w.admin);
    const visitorBefore = await pulse(w.student);
    expect(await pulse(w.admin)).toEqual(before); // nothing happened: the same answer
    expect(visitorBefore.work).toBeNull(); // review work is not a student's business

    const sub = await submit(w);
    const seen = await pulse(w.admin);
    expect(seen).toMatchObject({ unread: before.unread + 1, catalog: before.catalog });
    expect(seen.latest).not.toBe(before.latest);
    expect(seen.work).not.toBe(before.work);
    expect(await newest(w.admin)).toMatchObject({ href: "/admin/approvals", body: expect.stringMatching(/^Video, from /) });
    expect((await pulse(w.student)).catalog).toBe(visitorBefore.catalog); // not public yet

    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(200);
    expect(await newest(w.checker)).toMatchObject({ href: `/checker/review/${sub.id}` });
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear throughout." }).expect(200);
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" }).expect(200);
    expect((await pulse(w.student)).catalog).not.toBe(visitorBefore.catalog);
    expect(await newest(w.tutor)).toMatchObject({ title: expect.stringMatching(/was published/), href: `/videos/${sub.id}` });
    expect(await newest(w.checker)).toMatchObject({ title: expect.stringMatching(/was published/), body: "You recommended approval.", href: "/checker/history" });
  });

  it("returns content after a Reject recommendation with a note", async () => {
    const w = await world();
    const sub = await submit(w);
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Reject", comments: "Audio is unclear in places." }).expect(200);
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Return", note: "short" }).expect(400);
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Return", note: "Please fix the audio and resubmit." }).expect(200);
    const returned = (await w.tutor.get(`/content/${sub.id}`)).body.data;
    expect(returned).toMatchObject({ status: "Rejected", adminNote: "Please fix the audio and resubmit." });
    // the tutor revises and resubmits: a fresh review starts
    const again = (await w.tutor.put(`/content/${sub.id}`, { ...(await fill(w.tutor, video)), submit: true }).expect(200)).body.data;
    expect(again).toMatchObject({ status: "Submitted", recommendation: null, checkerComments: null, checkerId: null });
  });

  it("declines with the Checker's remarks when the Admin writes no message", async () => {
    const w = await world();
    const sub = await submit(w);
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Reject", comments: "Lesson 2 uses an outdated API." }).expect(200);
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Return" }).expect(200);
    expect((await w.tutor.get(`/content/${sub.id}`)).body.data).toMatchObject({ status: "Rejected", adminNote: "Lesson 2 uses an outdated API." });
    const tutor = await User.findOne({ email: "tutor@example.com" });
    expect(await Notification.findOne({ userId: tutor._id, title: /was declined/ })).toMatchObject({ body: "Lesson 2 uses an outdated API." });
    // Without a Checker review the Admin must write the reason.
    const direct = await submit(w);
    await w.admin.post(`/reviews/${direct.id}/decision`, { decision: "Return" }).expect(400);
  });

  it("lets the admin decide directly, without or against a checker review (D3 as revised 2026-12-12)", async () => {
    const w = await world();
    // Straight from Submitted: published without any checker
    const first = await submit(w);
    const published = (await w.admin.post(`/reviews/${first.id}/decision`, { decision: "Publish" }).expect(200)).body.data;
    expect(published).toMatchObject({ status: "Published", directDecision: true, checkerId: null });
    // While with a checker: returned directly, and the checker is told the review is no longer needed
    const second = await submit(w);
    await w.admin.post(`/reviews/${second.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.admin.post(`/reviews/${second.id}/decision`, { decision: "Return", note: "Please add an introduction first." }).expect(200);
    await w.checker.post(`/reviews/${second.id}/recommendation`, { recommendation: "Approve", comments: "Too late to review this." }).expect(409);
    const checker = await User.findOne({ email: "checker@example.com" });
    expect((await Notification.find({ userId: checker._id })).map((n) => n.title)).toEqual(expect.arrayContaining([expect.stringMatching(/no longer needed/)]));
    // Against a Reject recommendation: the admin may still publish
    const third = await submit(w);
    await w.admin.post(`/reviews/${third.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${third.id}/recommendation`, { recommendation: "Reject", comments: "Audio is unclear in places." }).expect(200);
    expect((await w.admin.post(`/reviews/${third.id}/decision`, { decision: "Publish" }).expect(200)).body.data).toMatchObject({ status: "Published", directDecision: true });
    // A decided item cannot be decided again; tutors and checkers never decide
    await w.admin.post(`/reviews/${third.id}/decision`, { decision: "Return", note: "Too late for this one." }).expect(409);
    const fourth = await submit(w);
    await w.tutor.post(`/reviews/${fourth.id}/decision`, { decision: "Publish" }).expect(403);
  });

  it("reassigns for a fresh review, to another checker or the same one", async () => {
    const w = await world();
    const sub = await submit(w);
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Fine from my side." }).expect(200);
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Reassign", checkerId: w.checker2.id }).expect(200);
    const after = (await w.admin.get(`/content/${sub.id}`)).body.data;
    expect(after).toMatchObject({ status: "WithChecker", checkerId: w.checker2.id, recommendation: null });
    // the same Checker can be asked again (owner's decision, 2026-12-15); the item itself is not counted twice
    await w.checker2.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Reject", comments: "Needs clearer audio." }).expect(200);
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Reassign", checkerId: w.checker2.id }).expect(200);
    expect((await w.admin.get(`/content/${sub.id}`)).body.data).toMatchObject({ status: "WithChecker", checkerId: w.checker2.id });
  });

  it("lets the Checker tick a course's lessons and the Admin mark work urgent (owner's request, 2026-12-15)", async () => {
    const w = await world();
    const twoLessons = { ...course, sections: [{ title: "Intro", lessons: [{ title: "Welcome" }, { title: "Setup" }] }] };
    const sub = await submit(w, twoLessons);
    expect(sub).toMatchObject({ urgent: false, reviewProgress: null });
    await w.checker.put(`/reviews/${sub.id}/urgent`, { urgent: true }).expect(403);
    expect((await w.admin.put(`/reviews/${sub.id}/urgent`, { urgent: true }).expect(200)).body.data.urgent).toBe(true);
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checker.id }).expect(200);
    const assigned = (await w.admin.get(`/content/${sub.id}`)).body.data;
    expect(assigned).toMatchObject({ urgent: true, reviewProgress: { reviewed: 0, total: 2 } });
    expect(assigned.assignedAt).toBeTruthy();
    const checker = await User.findOne({ email: "checker@example.com" });
    expect((await Notification.find({ userId: checker._id })).map((n) => n.title)).toEqual(expect.arrayContaining([expect.stringMatching(/New content assigned/)]));

    await w.checker2.put(`/reviews/${sub.id}/lessons`, { lesson: "0:0", reviewed: true }).expect(403);
    await w.checker.put(`/reviews/${sub.id}/lessons`, { lesson: "0:9", reviewed: true }).expect(400);
    await w.checker.put(`/reviews/${sub.id}/lessons`, { lesson: "0:0", reviewed: true }).expect(200);
    await w.checker.put(`/reviews/${sub.id}/lessons`, { lesson: "0:0", reviewed: true }).expect(200); // ticking twice counts once
    expect((await w.checker.put(`/reviews/${sub.id}/lessons`, { lesson: "0:1", reviewed: true }).expect(200)).body.data.reviewProgress).toEqual({ reviewed: 2, total: 2 });
    expect((await w.checker.put(`/reviews/${sub.id}/lessons`, { lesson: "0:1", reviewed: false }).expect(200)).body.data.reviewedLessons).toEqual(["0:0"]);

    // A reassigned review starts with no ticks; a decision clears the urgent flag.
    await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Reassign", checkerId: w.checker2.id }).expect(200);
    expect((await w.admin.get(`/content/${sub.id}`)).body.data.reviewProgress).toEqual({ reviewed: 0, total: 2 });
    const published = (await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish", note: "Fine." }).expect(200)).body.data;
    expect(published.urgent).toBe(false);
    await w.checker2.put(`/reviews/${sub.id}/lessons`, { lesson: "0:0", reviewed: true }).expect(409);
    await w.admin.put(`/reviews/${sub.id}/urgent`, { urgent: true }).expect(409);

    // A video has no lessons to tick.
    const vid = await submit(w);
    await w.admin.post(`/reviews/${vid.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.put(`/reviews/${vid.id}/lessons`, { lesson: "0:0", reviewed: true }).expect(409);
  });

  it("lists checkers for the admin only, and every review route needs sign-in and CSRF", async () => {
    const w = await world();
    expect((await w.admin.get("/reviews/checkers").expect(200)).body.data.items.map((c) => c.name).sort()).toEqual(["checker", "checker2"]);
    await w.tutor.get("/reviews/checkers").expect(403);
    await request(app).get("/api/v1/content").expect(401);
    const sub = await submit(w);
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({ email: "admin@example.com", password: PASSWORD }).expect(200);
    await agent.post(`/api/v1/reviews/${sub.id}/assign`).send({ checkerId: w.checker.id }).expect(403); // no CSRF header
    expect((await request(app).get("/api/v1/nope").expect(404)).body.error.code).toBe("NOT_FOUND");
  });
});

describe("tutor applications (M1-FE-4, D4)", () => {
  const application = { bio: "I have taught JavaScript for ten years to beginners.", languages: ["javascript"], qualifications: "BSc Computer Science", sampleUrl: "https://example.com/sample" };

  it("lets a student apply once, only an admin decide, and approval adds the Tutor role", async () => {
    const w = await world();
    await w.student.post("/tutor-applications", { ...application, languages: [] }).expect(400);
    await w.student.post("/tutor-applications", { ...application, sampleUrl: "http://insecure.example" }).expect(400);
    const created = (await w.student.post("/tutor-applications", application).expect(201)).body.data;
    await w.student.post("/tutor-applications", application).expect(409); // one pending application at a time
    await w.tutor.post("/tutor-applications", application).expect(409); // already a Tutor
    expect((await w.student.get("/tutor-applications")).body.data.items).toHaveLength(1);
    expect((await w.tutor2.get("/tutor-applications")).body.data.items).toHaveLength(0); // only your own
    await w.student.post(`/tutor-applications/${created.id}/decision`, { decision: "Approve" }).expect(403);
    await w.admin.post(`/tutor-applications/${created.id}/decision`, { decision: "Reject", note: "short" }).expect(400);
    // The checklist is optional (owner's request, 2026-12-28): the Admin ticks any criteria, or none; the applicant never sees it.
    const ALL = ["identity", "expertise", "experience", "sample", "communication", "conduct"];
    await w.admin.post(`/tutor-applications/${created.id}/decision`, { decision: "Approve", criteriaMet: [...ALL, "made-up"] }).expect(400);
    const decided = (await w.admin.post(`/tutor-applications/${created.id}/decision`, { decision: "Approve", criteriaMet: ALL.slice(1) }).expect(200)).body.data;
    expect(decided.criteriaMet).toEqual(ALL.slice(1));
    expect((await w.student.get("/tutor-applications")).body.data.items[0]).not.toHaveProperty("criteriaMet");
    await w.admin.post(`/tutor-applications/${created.id}/decision`, { decision: "Approve", criteriaMet: ALL }).expect(409); // already decided
    const user = await User.findOne({ email: "student@example.com" });
    expect(user.roles).toEqual(expect.arrayContaining(["student", "tutor"]));
    expect(user.tutorId).toBe(`t-${user._id}`);
    expect((await w.admin.get("/tutor-applications")).body.data.items[0]).toMatchObject({ status: "Approved", applicantName: "student", criteriaMet: ALL.slice(1) });
  });

  it("lets the admin approve directly, with no criteria ticked", async () => {
    const w = await world();
    const created = (await w.student.post("/tutor-applications", application).expect(201)).body.data;
    expect((await w.admin.post(`/tutor-applications/${created.id}/decision`, { decision: "Approve" }).expect(200)).body.data).toMatchObject({ status: "Approved", criteriaMet: [] });
    expect((await User.findOne({ email: "student@example.com" })).roles).toContain("tutor");
  });

  it("lets only an admin delete an application; the Tutor role stays and the applicant may apply again", async () => {
    const w = await world();
    const pending = (await w.student.post("/tutor-applications", application).expect(201)).body.data;
    await w.student.del(`/tutor-applications/${pending.id}`).expect(403);
    await w.admin.del("/tutor-applications/not-an-id").expect(404);
    await w.admin.del(`/tutor-applications/${new mongoose.Types.ObjectId()}`).expect(404);
    await request(app).delete(`/api/v1/tutor-applications/${pending.id}`).expect(401);
    expect((await w.admin.del(`/tutor-applications/${pending.id}`).expect(200)).body.data).toEqual({ id: pending.id, deleted: true });
    await w.admin.del(`/tutor-applications/${pending.id}`).expect(404);
    expect((await w.admin.get("/tutor-applications")).body.data.items).toHaveLength(0);
    // With the pending application gone, the student can apply again; deleting an approved one keeps the Tutor role.
    const again = (await w.student.post("/tutor-applications", application).expect(201)).body.data;
    await w.admin.post(`/tutor-applications/${again.id}/decision`, { decision: "Approve" }).expect(200);
    await w.admin.del(`/tutor-applications/${again.id}`).expect(200);
    expect((await User.findOne({ email: "student@example.com" })).roles).toContain("tutor");
  });

  it("marks an application whose applicant account no longer exists", async () => {
    const w = await world();
    await TutorApplication.create({ userId: new mongoose.Types.ObjectId(), bio: application.bio, languages: application.languages, qualifications: application.qualifications });
    const [orphan] = (await w.admin.get("/tutor-applications")).body.data.items;
    expect(orphan).toMatchObject({ applicantName: "", email: "", accountDeleted: true });
    await w.admin.del(`/tutor-applications/${orphan.id}`).expect(200);
  });
});

describe("editing published content (M3-FE-8: edits go back to review, the live version stays)", () => {
  const review = async (w, id) => {
    await w.admin.post(`/reviews/${id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear for learners." }).expect(200);
    return w.admin.post(`/reviews/${id}/decision`, { decision: "Publish" }).expect(200);
  };

  it("a revision is reviewed while the original stays live, then applied to it in place", async () => {
    const w = await world();
    const original = (await w.tutor.post("/content", { ...(await fill(w.tutor, video)), submit: true }).expect(201)).body.data;
    await review(w, original.id);
    const live = (await request(app).get(`/api/v1/catalog/videos/${original.id}`).expect(200)).body.data;
    expect(live.title).toBe(video.title);

    // Published content cannot be changed directly, by its owner or anyone else.
    await w.tutor.put(`/content/${original.id}`, { ...video, title: "Changed directly" }).expect(403);
    await w.tutor2.post(`/content/${original.id}/revise`).expect(403);

    const rev = (await w.tutor.post(`/content/${original.id}/revise`).expect(201)).body.data;
    expect(rev).toMatchObject({ status: "Draft", revisionOf: original.id, title: video.title });
    expect((await w.tutor.post(`/content/${original.id}/revise`).expect(200)).body.data.id).toBe(rev.id); // one open revision
    await w.tutor.post(`/content/${rev.id}/revise`).expect(409); // a revision is not itself revised

    // The video itself cannot change in an edit (owner's decision, 2026-12-15); its details can.
    const swapped = await fill(w.tutor, { ...video, title: "Closures, revised" });
    expect((await w.tutor.put(`/content/${rev.id}`, { ...swapped, submit: true }).expect(400)).body.error.details.file).toMatch(/can't change/);
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, submit: true }).expect(400); // nothing changed yet
    const edited = { ...video, file: rev.file, title: "Closures, revised", description: "Updated examples and a new recording.", categoryId: "python" };
    const saved = (await w.tutor.put(`/content/${rev.id}`, { ...edited, submit: true }).expect(200)).body.data;
    expect(saved.minorEdit).toBe(false);
    expect(saved.changes.map((c) => c.field)).toEqual(["title", "description", "categoryId"]);
    expect(saved.changes[0]).toMatchObject({ label: "Title", before: video.title, after: "Closures, revised" });
    // Still the old version for learners while the edit is in review.
    expect((await request(app).get(`/api/v1/catalog/videos/${original.id}`).expect(200)).body.data.title).toBe(video.title);
    const [first] = (await w.admin.get("/content").expect(200)).body.data.items.filter((c) => c.revisionOf === original.id);
    expect(first.status).toBe("Submitted");

    const applied = (await review(w, rev.id)).body.data;
    expect(applied).toMatchObject({ id: original.id, status: "Published", title: "Closures, revised", revisionOf: null });
    expect(applied.file.uploadId).toBe(edited.file.uploadId);
    expect(await Content.exists({ _id: rev.id })).toBeNull(); // the copy is gone
    const now = (await request(app).get(`/api/v1/catalog/videos/${original.id}`).expect(200)).body.data;
    expect(now).toMatchObject({ id: original.id, title: "Closures, revised", videoId: edited.file.uploadId });
    expect((await Notification.find({ title: /Your changes to “Closures, revised” were published/ })).length).toBe(1);
  });

  it("a returned revision leaves the live version untouched, and drafts are still edited directly", async () => {
    const w = await world();
    const original = (await w.tutor.post("/content", { ...(await fill(w.tutor, video)), submit: true }).expect(201)).body.data;
    await review(w, original.id);
    const rev = (await w.tutor.post(`/content/${original.id}/revise`).expect(201)).body.data;
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, categoryId: "python", title: "A worse title", submit: true }).expect(200);
    await w.admin.post(`/reviews/${rev.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${rev.id}/recommendation`, { recommendation: "Reject", comments: "The new title is less clear than before." }).expect(200);
    await w.admin.post(`/reviews/${rev.id}/decision`, { decision: "Return", note: "Keep the original title, it was clearer." }).expect(200);
    expect((await request(app).get(`/api/v1/catalog/videos/${original.id}`).expect(200)).body.data.title).toBe(video.title);
    expect((await w.tutor.post(`/content/${original.id}/revise`).expect(200)).body.data).toMatchObject({ id: rev.id, status: "Rejected" }); // reopened for changes

    const draft = (await w.tutor.post("/content", await fill(w.tutor, { ...video, title: "Just a draft" })).expect(201)).body.data;
    await w.tutor.post(`/content/${draft.id}/revise`).expect(409);
  });

  it("a minor edit goes straight to the Admin, and the Tutor can withdraw an edit under review (owner's requests, 2026-12-15)", async () => {
    const w = await world();
    const original = (await w.tutor.post("/content", { ...(await fill(w.tutor, video)), submit: true }).expect(201)).body.data;
    await review(w, original.id);
    const rev = (await w.tutor.post(`/content/${original.id}/revise`).expect(201)).body.data;
    const minor = (await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, title: "Closures, explained", submit: true }).expect(200)).body.data;
    expect(minor).toMatchObject({ status: "AwaitingAdmin", minorEdit: true, checkerId: null });
    expect(await Notification.exists({ title: /Minor edit waiting for your decision/ })).not.toBeNull();
    await w.tutor2.post(`/content/${rev.id}/withdraw`).expect(403);
    await w.tutor.post(`/content/${original.id}/withdraw`).expect(409); // the live version is not an edit
    expect((await w.tutor.post(`/content/${rev.id}/withdraw`).expect(200)).body.data).toMatchObject({ status: "Draft", submittedAt: null });
    await w.tutor.post(`/content/${rev.id}/withdraw`).expect(409); // already withdrawn

    // A bigger edit goes to a Checker; withdrawing it tells the Checker.
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, categoryId: "python", submit: true }).expect(200);
    await w.admin.post(`/reviews/${rev.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.tutor.post(`/content/${rev.id}/withdraw`).expect(200);
    expect(await Notification.exists({ userId: w.checker.id, body: /withdrew these changes/ })).not.toBeNull();
    // Admin publishing a minor edit is a direct decision and updates the live title.
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, title: "Closures, explained", submit: true }).expect(200);
    const applied = (await w.admin.post(`/reviews/${rev.id}/decision`, { decision: "Publish" }).expect(200)).body.data;
    expect(applied).toMatchObject({ id: original.id, title: "Closures, explained", directDecision: true });
  });

  it("keeps a Checker's review, binds the decision to the version seen, and never publishes an edit without its original (security review)", async () => {
    const w = await world();
    const original = (await w.tutor.post("/content", { ...(await fill(w.tutor, video)), submit: true }).expect(201)).body.data;
    await review(w, original.id);
    const rev = (await w.tutor.post(`/content/${original.id}/revise`).expect(201)).body.data;
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, categoryId: "python", submit: true }).expect(200);
    await w.admin.post(`/reviews/${rev.id}/assign`, { checkerId: w.checker.id }).expect(200);
    await w.checker.post(`/reviews/${rev.id}/recommendation`, { recommendation: "Reject", comments: "The category is wrong for this video." }).expect(200);
    await w.tutor.post(`/content/${rev.id}/withdraw`).expect(409); // the Checker's review is not erased

    // A decision on an older version is refused.
    const seen = (await w.admin.get(`/content/${rev.id}`).expect(200)).body.data;
    await w.admin.post(`/reviews/${rev.id}/decision`, { decision: "Publish", submittedAt: "2000-01-01T00:00:00.000Z" }).expect(409);
    await w.admin.post(`/reviews/${rev.id}/decision`, { decision: "Return", note: "Keep the original category.", submittedAt: seen.submittedAt }).expect(200);

    // With the original removed, the edit can't be resubmitted or published on its own.
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, title: "Closures, again", submit: true }).expect(200);
    await w.admin.del(`/content/${original.id}`, { reason: "Removed for the security review test." }).expect(200);
    await w.admin.post(`/reviews/${rev.id}/decision`, { decision: "Publish" }).expect(409);
    expect((await Content.findById(rev.id)).status).toBe("AwaitingAdmin");
    await w.admin.post(`/reviews/${rev.id}/decision`, { decision: "Return", note: "The original was removed, sorry." }).expect(200);
    await w.tutor.put(`/content/${rev.id}`, { ...video, file: rev.file, title: "Closures, again", submit: true }).expect(409);
  });

  it("refuses a save that read an older state of the content (security review)", async () => {
    const w = await world();
    const draft = (await w.tutor.post("/content", await fill(w.tutor, video)).expect(201)).body.data;
    const stale = await Content.findById(draft.id);
    await w.tutor.put(`/content/${draft.id}`, { ...video, file: draft.file, title: "Submitted version", submit: true }).expect(200);
    // A second save that had read the draft before the submit must not land.
    stale.$where = { status: stale.status, updatedAt: stale.updatedAt };
    stale.set({ title: "Overwritten", status: "Draft" });
    await expect(stale.save()).rejects.toMatchObject({ name: "DocumentNotFoundError" });
    expect(await Content.findById(draft.id)).toMatchObject({ title: "Submitted version", status: "Submitted" });
  });

  it("existing lesson videos stay in a course edit; new lessons and renames are listed as changes", async () => {
    const w = await world();
    const original = (await w.tutor.post("/content", { ...(await fill(w.tutor, course)), submit: true }).expect(201)).body.data;
    await review(w, original.id);
    const rev = (await w.tutor.post(`/content/${original.id}/revise`).expect(201)).body.data;
    const [section] = rev.sections;
    const swapped = await fill(w.tutor, { ...course, sections: [{ ...section, lessons: [{ ...section.lessons[0], file: undefined }] }] });
    await w.tutor.put(`/content/${rev.id}`, { ...swapped, submit: true }).expect(400);
    const grown = await fill(w.tutor, { ...course, sections: [{ ...section, lessons: [{ ...section.lessons[0], title: "Welcome aboard" }, { title: "Routing" }] }] });
    const saved = (await w.tutor.put(`/content/${rev.id}`, { ...grown, submit: true }).expect(200)).body.data;
    expect(saved).toMatchObject({ status: "Submitted", minorEdit: false });
    expect(saved.changes.map((c) => c.label)).toEqual(["Lesson renamed", "New lesson"]);
  });
});
