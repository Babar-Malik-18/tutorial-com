import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { createLocalStorage } from "../src/lib/storage.js";
import { AccountAppeal, Appeal, Caption, Comment, Content, CourseReview, Enrollment, History, Like, ModerationCase, Notification, Playlist, Report, SubtitleJob, Upload, User } from "../src/models/index.js";
import { TEST_UPLOAD_DIR } from "./helpers.js";

/** Removed content is deleted for good (owner's request, 2026-12-28; M3-FE-6): by itself when the appeals are over, or by an Admin. */
const PASSWORD = "Strong#Pass123";
const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);
const storage = createLocalStorage(TEST_UPLOAD_DIR);
let mongod;
let app;
let admin;
let tutor;
let student;
let passwordHash;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  passwordHash = await hashPassword(PASSWORD);
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR }), storage, logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
  const make = (name, roles, extra) => User.create({ name, email: `${name}@example.com`, passwordHash, emailVerified: true, roles, ...extra });
  [admin, tutor, student] = await Promise.all([make("admin", ["admin"]), make("tutor", ["student", "tutor"], { tutorId: "t-one" }), make("student", ["student"])]);
});

async function signIn(user) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ email: user.email, password: PASSWORD }).expect(200);
  const csrf = res.headers["set-cookie"].map((c) => c.split(";")[0]).find((c) => c.startsWith("csrf=")).slice(5);
  return { get: (p) => agent.get(`/api/v1${p}`), post: (p, b) => agent.post(`/api/v1${p}`).set("x-csrf-token", csrf).send(b ?? {}), del: (p) => agent.delete(`/api/v1${p}`).set("x-csrf-token", csrf).send({}) };
}
async function file(kind, ext, extra = {}) {
  const storageKey = `${randomUUID()}.${ext}`;
  await storage.save(storageKey, Readable.from([Buffer.from("bytes")]), { maxBytes: 100 });
  return Upload.create({ ownerId: tutor._id, kind, name: `a.${ext}`, mimeType: "x/y", sizeBytes: 5, storageKey, ...extra });
}
const stored = (upload) => storage.size(upload.storageKey).then(() => true, () => false);
/** A video an Admin removed `days` ago. */
const removedVideo = (days, extra = {}) =>
  Content.create({ type: "Video", ownerId: tutor._id, tutorId: "t-one", tutorName: "tutor", title: "Old video", status: "Removed", previousStatus: "Published", removedAt: ago(days), removedBy: admin._id, removalReason: "Test upload", ...extra });
const appeal = (c, number, status, decidedDaysAgo) =>
  Appeal.create({ contentId: c._id, ownerId: tutor._id, removedAt: c.removedAt, number, message: "Please bring this content back to the site.", status, decidedAt: decidedDaysAgo === undefined ? null : ago(decidedDaysAgo) });
const exists = async (c) => Boolean(await Content.exists({ _id: c._id }));
const cleanUp = () => app.locals.cleanup.run();

describe("removed content is deleted by itself when the appeals are over", () => {
  it("30 days after the removal when no appeal was sent, and the Tutor is told", async () => {
    const [old, recent] = [await removedVideo(31), await removedVideo(29, { title: "Recent" })];
    await cleanUp();
    expect([await exists(old), await exists(recent)]).toEqual([false, true]);
    expect(await Notification.countDocuments({ userId: tutor._id, title: "“Old video” was deleted for good" })).toBe(1);
    await cleanUp(); // running again changes nothing
    expect(await Notification.countDocuments({ userId: tutor._id })).toBe(1);
  });

  it("never while an appeal waits for a decision", async () => {
    const c = await removedVideo(200);
    await appeal(c, 1, "Pending");
    await cleanUp();
    expect(await exists(c)).toBe(true);
  });

  it("after a rejected first appeal only when the time for the second one has passed", async () => {
    const [open, over] = [await removedVideo(100), await removedVideo(100)];
    await appeal(open, 1, "Rejected", 59); // the second appeal opened 29 days ago
    await appeal(over, 1, "Rejected", 61);
    await cleanUp();
    expect([await exists(open), await exists(over)]).toEqual([true, false]);
  });

  it("30 days after the last appeal was rejected", async () => {
    const [recent, over] = [await removedVideo(200), await removedVideo(200)];
    for (const [c, days] of [[recent, 29], [over, 31]]) {
      await appeal(c, 1, "Rejected", 100);
      await appeal(c, 2, "Rejected", days);
    }
    await cleanUp();
    expect([await exists(recent), await exists(over)]).toEqual([true, false]);
  });

  it("not content its own Tutor removed, not content that came down with an account, not while the Tutor can't sign in to appeal", async () => {
    const own = await removedVideo(300, { removedBy: tutor._id });
    const withAccount = await removedVideo(300, { removedWithAccount: true });
    await cleanUp();
    const c = await removedVideo(300);
    await User.updateOne({ _id: tutor._id }, { suspendedAt: new Date() });
    await cleanUp();
    expect([await exists(own), await exists(withAccount), await exists(c)]).toEqual([true, true, true]);
  });

  it("one failure does not stop the rest", async () => {
    const video = await file("video", "mp4");
    const first = await removedVideo(40, { file: { uploadId: String(video._id) } });
    const second = await removedVideo(35);
    const remove = storage.remove;
    storage.remove = async () => { throw new Error("storage is down"); };
    await cleanUp().finally(() => { storage.remove = remove; });
    expect([await exists(first), await exists(second)]).toEqual([false, false]);
    expect(await Upload.exists({ _id: video._id })).toBeTruthy(); // its row stays, so the file can still be found
  });
});

describe("what goes with it", () => {
  it("a course goes with its files, captions, enrollments, comments, ratings and reports; other content keeps its own", async () => {
    const [video, vtt, thumb, shared] = [await file("video", "mp4"), await file("subtitle", "vtt"), await file("thumbnail", "jpg"), await file("video", "mp4")];
    const translated = await file("subtitle", "vtt", { sourceUploadId: vtt._id });
    const generated = await file("subtitle", "vtt", { generatedFrom: video._id });
    const unrelated = await file("video", "mp4");
    const id = (u) => String(u._id);
    const lessons = [
      { id: "l-1", title: "One", file: { uploadId: id(video) }, subtitles: { mode: "upload", tracks: [{ uploadId: id(vtt) }] } },
      { id: "l-2", title: "Two", file: { uploadId: id(shared) } },
    ];
    const c = await removedVideo(31, { type: "Course", title: "Old course", thumbnail: { uploadId: id(thumb) }, sections: [{ id: "s-1", title: "Start", lessons }] });
    const other = await Content.create({ type: "Course", ownerId: tutor._id, tutorId: "t-one", title: "Live", status: "Published", sections: [{ id: "s-9", title: "S", lessons: [{ id: "l-9", title: "Nine", file: { uploadId: id(shared) } }] }] });
    const edit = await Content.create({ type: "Course", ownerId: tutor._id, tutorId: "t-one", title: "Old course, edited", status: "Draft", revisionOf: c._id, sections: [] });
    for (const [item, lessonId] of [[c, "l-1"], [other, "l-9"]]) {
      const by = { userId: student._id, courseId: String(item._id), lessonId, lessonTitle: "x", courseTitle: "y" };
      await Promise.all([
        Enrollment.create({ userId: student._id, courseId: item._id }),
        History.create(by),
        Like.create(by),
        Comment.create({ userId: student._id, lessonId, name: "s", text: "hi" }),
        Caption.create({ contentId: item._id, lessonId, language: "ur", sourceUploadId: "a", sourceLanguage: "en" }),
        CourseReview.create({ courseId: item._id, userId: student._id, rating: 5 }),
        Report.create({ userId: student._id, contentId: item._id, reason: "spam" }),
        ModerationCase.create({ contentId: item._id }),
      ]);
    }
    await Playlist.create({ userId: student._id, name: "Later", items: [{ courseId: id(c), lessonId: "l-1" }, { courseId: id(other), lessonId: "l-9" }] });
    await SubtitleJob.create({ ownerId: tutor._id, videoUploadId: video._id, status: "done", resultUploadId: generated._id });
    await appeal(c, 1, "Rejected", 61);

    await cleanUp();
    expect([await exists(c), await exists(edit), await exists(other)]).toEqual([false, false, true]);
    expect(await Promise.all([video, vtt, thumb, translated, generated].map(stored))).toEqual([false, false, false, false, false]);
    expect(await Promise.all([shared, unrelated].map(stored))).toEqual([true, true]); // used by the live course; not part of this one
    expect((await Upload.find()).map(id).sort()).toEqual([id(shared), id(unrelated)].sort());
    for (const Model of [Enrollment, History, Like, Comment, Caption, CourseReview, Report, ModerationCase]) expect([Model.modelName, await Model.countDocuments()]).toEqual([Model.modelName, 1]);
    expect((await Playlist.findOne()).items.map((i) => i.lessonId)).toEqual(["l-9"]);
    expect([await Appeal.countDocuments(), await SubtitleJob.countDocuments()]).toEqual([0, 0]);
  });

  it("deleting a removed edit leaves the live course, its files and its learners alone", async () => {
    const video = await file("video", "mp4");
    const sections = [{ id: "s-1", title: "Start", lessons: [{ id: "l-1", title: "One", file: { uploadId: String(video._id) } }] }];
    const live = await Content.create({ type: "Course", ownerId: tutor._id, tutorId: "t-one", title: "Live", status: "Published", sections });
    const edit = await removedVideo(31, { type: "Course", revisionOf: live._id, sections });
    await Comment.create({ userId: student._id, lessonId: "l-1", name: "s", text: "hi" });
    await cleanUp();
    expect([await exists(edit), await exists(live), await stored(video), await Comment.countDocuments()]).toEqual([false, true, true, 1]);
  });
});

describe("an Admin deletes removed content for good", () => {
  it("at any time after the removal, and only an Admin", async () => {
    const c = await removedVideo(1);
    const own = await removedVideo(1, { title: "Own", removedBy: tutor._id });
    await request(app).delete(`/api/v1/content/${c._id}/permanent`).expect(401);
    await (await signIn(tutor)).del(`/content/${c._id}/permanent`).expect(403);
    const a = await signIn(admin);
    await a.del(`/content/${c._id}/permanent`).expect(200);
    await a.del(`/content/${own._id}/permanent`).expect(200);
    expect([await exists(c), await exists(own)]).toEqual([false, false]);
    expect(await Notification.exists({ userId: tutor._id, title: "“Old video” was deleted for good" })).toBeTruthy();
    await a.del(`/content/${c._id}/permanent`).expect(404);
  });

  it("not content that is still up, and not while an appeal waits", async () => {
    const live = await Content.create({ type: "Video", ownerId: tutor._id, tutorId: "t-one", title: "Live", status: "Published" });
    const waiting = await removedVideo(5);
    await appeal(waiting, 1, "Pending");
    const withAccount = await removedVideo(5, { removedWithAccount: true });
    await AccountAppeal.create({ userId: tutor._id, removedAt: withAccount.removedAt, number: 1, message: "Please open my account again, I fixed it." });
    const a = await signIn(admin);
    expect((await a.del(`/content/${live._id}/permanent`).expect(409)).body.error.message).toMatch(/Remove it first/);
    for (const c of [waiting, withAccount]) expect((await a.del(`/content/${c._id}/permanent`).expect(409)).body.error.message).toMatch(/appeal/);
    expect([await exists(live), await exists(waiting), await exists(withAccount)]).toEqual([true, true, true]);
  });
});

it("the content list says when each removed item will be deleted", async () => {
  const plain = await removedVideo(10, { title: "Plain" });
  const waiting = await removedVideo(10, { title: "Waiting" });
  await appeal(waiting, 1, "Pending");
  const rejected = await removedVideo(50, { title: "Rejected once" });
  const { decidedAt } = await appeal(rejected, 1, "Rejected", 5);
  await removedVideo(10, { title: "Own", removedBy: tutor._id });
  for (const user of [admin, tutor]) {
    const { items } = (await (await signIn(user)).get("/content").expect(200)).body.data;
    expect(Object.fromEntries(items.map((i) => [i.title, i.deletesAt]))).toEqual({
      Plain: new Date(plain.removedAt.getTime() + 30 * DAY).toISOString(),
      Waiting: null,
      "Rejected once": new Date(decidedAt.getTime() + 60 * DAY).toISOString(),
      Own: null,
    });
  }
});
