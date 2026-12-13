import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { hashPassword } from "../src/lib/security.js";
import { Content, Upload, User } from "../src/models/index.js";
import { MP4, TEST_UPLOAD_DIR, VTT, WEBM, fill, uploadVideo } from "./helpers.js";

const PASSWORD = "Strong#Pass123";
let mongod;
let app;
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp({ config: loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR, UPLOAD_MAX_BYTES: "4096", VIDEO_MAX_SECONDS: "600" }), logger: { error: () => {} } });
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
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  const csrf = cookieValue(res, "csrf");
  const call = (method, path, body) => {
    const r = agent[method](`/api/v1${path}`).set("x-csrf-token", csrf);
    return body === undefined ? r : r.send(body);
  };
  return { get: (p) => agent.get(`/api/v1${p}`), post: (p, b) => call("post", p, b ?? {}), put: (p, b) => call("put", p, b), del: (p, b) => call("delete", p, b) };
}
async function world() {
  await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
  await makeUser("tutor2@example.com", ["student", "tutor"], { tutorId: "t-two" });
  await makeUser("admin@example.com", ["student", "admin"]);
  const checker = await makeUser("checker@example.com", ["student", "checker"]);
  await makeUser("ann@example.com", ["student"]);
  await makeUser("bob@example.com", ["student"]);
  return { tutor: await signIn("tutor@example.com"), tutor2: await signIn("tutor2@example.com"), admin: await signIn("admin@example.com"), checker: await signIn("checker@example.com"), ann: await signIn("ann@example.com"), bob: await signIn("bob@example.com"), checkerId: String(checker._id) };
}
const raw = (res, cb) => {
  const chunks = [];
  res.on("data", (c) => chunks.push(c));
  res.on("end", () => cb(null, Buffer.concat(chunks)));
};
const fetchMedia = (agent, id, range) => {
  const r = agent.get(`/media/${id}`).buffer(true).parse(raw);
  return range ? r.set("Range", range) : r;
};
const video = { type: "Video", title: "Closures in JavaScript", description: "How closures capture variables, with examples.", categoryId: "javascript" };
const course = { type: "Course", title: "Python for Beginners", description: "Learn the basics of Python programming.", categoryId: "python", level: "Beginner", priceMinor: 0, sections: [{ title: "Start", lessons: [{ title: "Hello", isFreePreview: true }, { title: "Variables" }] }] };
async function publish(w, body) {
  const sub = (await w.tutor.post("/content", { ...(await fill(w.tutor, body)), submit: true }).expect(201)).body.data;
  await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checkerId }).expect(200);
  await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Clear and accurate content." }).expect(200);
  await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" }).expect(200);
  return sub;
}

describe("uploads (M3-FE-1, M4-FE-1; D11 limits)", () => {
  it("only Tutors upload, and the upload is stored with its description", async () => {
    const w = await world();
    await w.ann.put("/uploads/video").set("Content-Type", "video/mp4").send(MP4).expect(403);
    const up = await uploadVideo(w.tutor, { name: "closures.mp4", duration: 125 });
    expect(up).toMatchObject({ kind: "video", name: "closures.mp4", mimeType: "video/mp4", sizeBytes: MP4.length, durationSec: 125, storage: "local" });
    expect((await Upload.findById(up.uploadId)).ownerId.toString()).toBe((await User.findOne({ email: "tutor@example.com" }))._id.toString());
    expect((await uploadVideo(w.tutor, { buffer: WEBM, type: "video/webm", name: "a.webm" })).mimeType).toBe("video/webm");
  });

  it("checks type, real format, size and length", async () => {
    const w = await world();
    const put = (type, body, duration = "60") => w.tutor.put("/uploads/video").set("Content-Type", type).set("x-duration-sec", duration).send(body);
    expect((await put("application/pdf", MP4).expect(415)).body.error.code).toBe("UNSUPPORTED_TYPE");
    expect((await put("video/mp4", Buffer.from("this is not a video at all")).expect(400)).body.error.code).toBe("INVALID_FILE");
    expect((await put("video/webm", MP4).expect(400)).body.error.code).toBe("INVALID_FILE"); // declared WebM, but MP4 bytes
    expect((await put("video/mp4", Buffer.concat([MP4, Buffer.alloc(5000)])).expect(413)).body.error.code).toBe("FILE_TOO_LARGE");
    expect((await put("video/mp4", MP4, "601").expect(400)).body.error.code).toBe("VIDEO_TOO_LONG");
    expect((await put("video/mp4", MP4, "abc").expect(400)).body.error.code).toBe("VALIDATION_ERROR");
    expect(await Upload.countDocuments()).toBe(0); // nothing rejected is kept
  });

  it("accepts a WebVTT subtitle for a supported language only", async () => {
    const w = await world();
    const put = (language, type, body) => w.tutor.put(`/uploads/subtitle?language=${language}`).set("Content-Type", type).send(body);
    const up = (await put("ur", "text/vtt", VTT).expect(201)).body.data;
    expect(up).toMatchObject({ kind: "subtitle", language: "ur", mimeType: "text/vtt" });
    await put("xx", "text/vtt", VTT).expect(400);
    await put("off", "text/vtt", VTT).expect(400);
    expect((await put("en", "text/vtt", "not a subtitle file").expect(400)).body.error.code).toBe("INVALID_FILE");
    await put("en", "text/plain", VTT).expect(415);
  });
});

describe("playback (M4-FE-1)", () => {
  it("streams the whole file, a range, and rejects an impossible range", async () => {
    const w = await world();
    const up = await uploadVideo(w.tutor);
    const whole = await fetchMedia(w.tutor, up.uploadId).expect(200);
    expect(whole.headers["content-type"]).toMatch(/video\/mp4/);
    expect(whole.headers["accept-ranges"]).toBe("bytes");
    expect(whole.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(Buffer.compare(whole.body, MP4)).toBe(0);
    const part = await fetchMedia(w.tutor, up.uploadId, "bytes=4-11").expect(206);
    expect(part.headers["content-range"]).toBe(`bytes 4-11/${MP4.length}`);
    expect(part.body.toString("latin1")).toBe("ftypmp42");
    const tail = await fetchMedia(w.tutor, up.uploadId, "bytes=-8").expect(206);
    expect(tail.body.length).toBe(8);
    const open = await fetchMedia(w.tutor, up.uploadId, `bytes=${MP4.length - 2}-`).expect(206);
    expect(open.body.length).toBe(2);
    await fetchMedia(w.tutor, up.uploadId, `bytes=${MP4.length + 5}-`).expect(416);
    await fetchMedia(w.tutor, up.uploadId, "bytes=9-2").expect(416);
    await fetchMedia(w.tutor, up.uploadId, "lines=1-2").expect(416);
  });

  it("needs a sign-in, and an unpublished file is private to its owner, the assigned Checker and Admins", async () => {
    const w = await world();
    const up = await uploadVideo(w.tutor);
    await request(app).get(`/api/v1/media/${up.uploadId}`).expect(401);
    await fetchMedia(w.ann, up.uploadId).expect(404); // not attached to published content, so it does not even appear to exist
    await fetchMedia(w.tutor2, up.uploadId).expect(404);
    await fetchMedia(w.admin, up.uploadId).expect(200);
    await fetchMedia(w.ann, "not-an-id").expect(404);
    const sub = (await w.tutor.post("/content", { ...video, file: up, submit: true }).expect(201)).body.data;
    await fetchMedia(w.checker, up.uploadId).expect(404); // not yet assigned
    await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checkerId }).expect(200);
    await fetchMedia(w.checker, up.uploadId).expect(200);
    await fetchMedia(w.ann, up.uploadId).expect(404);
  });

  it("a published standalone video is open to any signed-in user", async () => {
    const w = await world();
    const pub = await publish(w, video);
    const up = (await w.tutor.get(`/content/${pub.id}`)).body.data.file;
    await fetchMedia(w.ann, up.uploadId).expect(200);
    const listed = (await request(app).get("/api/v1/catalog/videos").expect(200)).body.data.items.find((v) => v.id === pub.id);
    expect(listed).toMatchObject({ videoId: up.uploadId, subtitleTracks: [] });
  });

  it("a course lesson needs enrollment unless it is a free preview", async () => {
    const w = await world();
    const pub = await publish(w, course);
    const detail = (await request(app).get(`/api/v1/catalog/courses/${pub.id}`).expect(200)).body.data;
    const [preview, locked] = detail.sections[0].lessons;
    expect(preview.videoId).toBeTruthy();
    expect(JSON.stringify(detail)).not.toMatch(/storageKey|sizeBytes/); // storage details stay private
    await fetchMedia(w.ann, preview.videoId).expect(200);
    expect(JSON.parse((await fetchMedia(w.ann, locked.videoId).expect(403)).body.toString()).error.code).toBe("FORBIDDEN");
    await w.ann.post("/learning/enroll", { courseId: pub.id }).expect(201);
    await fetchMedia(w.ann, locked.videoId).expect(200);
    await fetchMedia(w.bob, locked.videoId).expect(403);
    await fetchMedia(w.tutor, locked.videoId).expect(200); // the owner
  });
});

describe("content and uploads (M3-FE-1, M3-FE-4)", () => {
  it("a video or lesson can only use the Tutor's own uploads, and submitting needs a video", async () => {
    const w = await world();
    const mine = await uploadVideo(w.tutor);
    const theirs = await uploadVideo(w.tutor2);
    expect((await w.tutor.post("/content", { ...video, file: theirs }).expect(400)).body.error.details.file).toMatch(/upload/i);
    await w.tutor.post("/content", { ...video, file: { name: "x.mp4", uploadId: "u1" } }).expect(400);
    const bare = await w.tutor.post("/content", { ...video, file: { name: "fake.mp4", sizeBytes: 1 }, submit: true }).expect(400); // metadata only
    expect(bare.body.error.details.file).toBeTruthy();
    const draft = (await w.tutor.post("/content", { ...video, file: { ...mine, sizeBytes: 999999, name: "hacked.mp4" } }).expect(201)).body.data;
    expect(draft.file).toMatchObject({ uploadId: mine.uploadId, name: "clip.mp4", sizeBytes: MP4.length, durationSec: 90 }); // stored from the upload record
    expect(draft.durationSec).toBe(90);
    const noVideo = await w.tutor.post("/content", { ...course, submit: true }).expect(400);
    expect(noVideo.body.error.details.sections).toMatch(/Upload a video for the lesson/);
    await w.tutor.post("/content", { ...course, sections: [{ title: "S", lessons: [{ title: "L", file: theirs }] }] }).expect(400);
  });

  it("lesson ids are issued by the server, so content cannot claim another course's lesson ids", async () => {
    const w = await world();
    const first = await publish(w, course);
    const firstIds = (await request(app).get(`/api/v1/catalog/courses/${first.id}`)).body.data.sections.flatMap((s) => s.lessons.map((l) => l.id));
    const filled = await fill(w.tutor2, course);
    const stolen = { ...filled, sections: [{ id: "s-x", title: "Start", lessons: [{ id: firstIds[0], title: "Hello", file: filled.sections[0].lessons[0].file }] }] };
    const draft = (await w.tutor2.post("/content", stolen).expect(201)).body.data;
    const ids = draft.sections.flatMap((s) => s.lessons.map((l) => l.id));
    expect(ids).toHaveLength(1);
    expect(firstIds).not.toContain(ids[0]);
    expect(draft.sections[0].id).not.toBe("s-x");
    // ids the server issued are kept when the Tutor saves the same draft again
    const again = (await w.tutor2.put(`/content/${draft.id}`, { ...stolen, sections: draft.sections }).expect(200)).body.data;
    expect(again.sections[0].lessons[0].id).toBe(ids[0]);
    expect((await Content.findById(draft.id)).sections[0].lessons[0].file.uploadId).toBeTruthy();
  });

  it("clearing watch history does not reopen the 24-hour view window", async () => {
    const w = await world();
    const pub = await publish(w, video);
    const counted = async (agent) => (await agent.post("/engage/history", { courseId: pub.id, lessonId: pub.id }).expect(200)).body.data.counted;
    expect(await counted(w.ann)).toBe(true);
    expect(await counted(w.ann)).toBe(false);
    await w.ann.del("/engage/history").expect(200);
    expect(await counted(w.ann)).toBe(false);
    const both = await Promise.all([counted(w.bob), counted(w.bob)]);
    expect(both.filter(Boolean)).toHaveLength(1); // two requests at once count once
    expect((await Content.findById(pub.id)).views).toBe(2);
  });
});

describe("subtitles (M7-FE-4, M7-FE-1)", () => {
  const sub = async (agent, language) => (await agent.put(`/uploads/subtitle?language=${language}`).set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;

  it("a video's subtitle files are listed publicly by language and can be read by anyone who may watch", async () => {
    const w = await world();
    const en = await sub(w.tutor, "en");
    const ur = await sub(w.tutor, "ur");
    const body = await fill(w.tutor, video);
    const draft = (await w.tutor.post("/content", { ...body, subtitles: { mode: "upload", tracks: [{ uploadId: en.uploadId, language: "zh" }, { uploadId: ur.uploadId }] } }).expect(201)).body.data;
    expect(draft.subtitles.tracks.map((t) => t.language)).toEqual(["en", "ur"]); // languages come from the upload records
    const submitted = (await w.tutor.put(`/content/${draft.id}`, { ...body, subtitles: draft.subtitles, submit: true }).expect(200)).body.data;
    await w.admin.post(`/reviews/${submitted.id}/assign`, { checkerId: w.checkerId }).expect(200);
    await w.checker.post(`/reviews/${submitted.id}/recommendation`, { recommendation: "Approve", comments: "Clear and accurate content." }).expect(200);
    await w.admin.post(`/reviews/${submitted.id}/decision`, { decision: "Publish" }).expect(200);
    const listed = (await request(app).get("/api/v1/catalog/videos").expect(200)).body.data.items.find((v) => v.id === submitted.id);
    expect(listed.subtitleTracks.map((t) => t.language)).toEqual(["en", "ur"]);
    const file = await fetchMedia(w.ann, listed.subtitleTracks[1].uploadId).expect(200);
    expect(file.headers["content-type"]).toMatch(/text\/vtt/);
    expect(file.body.toString()).toBe(VTT);
  });

  it("study notes: PDF, text or Markdown, checked by bytes, attached to a video and downloaded by viewers (M4-FE-5)", async () => {
    const w = await world();
    const put = (agent, body, type, name = "notes.pdf") => agent.put("/uploads/notes").set("content-type", type).set("x-file-name", name).send(body);
    await put(w.ann, Buffer.from("%PDF-1.4 hello"), "application/pdf").expect(403); // only Tutors upload
    await put(w.tutor, Buffer.from("not a pdf"), "application/pdf").expect(400);
    await put(w.tutor, Buffer.from([0x68, 0, 0x69]), "text/plain", "n.txt").expect(400); // binary is not text
    await put(w.tutor, Buffer.from("x"), "application/zip").expect(415);
    const notes = (await put(w.tutor, Buffer.from("# Closures\nA function plus its scope."), "text/markdown", "closures.md").expect(201)).body.data;
    const body = await fill(w.tutor, video);
    const draft = (await w.tutor.post("/content", { ...body, notes: { uploadId: notes.uploadId } }).expect(201)).body.data;
    expect(draft.notes).toMatchObject({ uploadId: notes.uploadId, fileName: "closures.md" });
    const other = (await put(w.tutor2, Buffer.from("text"), "text/plain", "x.txt").expect(201)).body.data;
    await w.tutor.post("/content", { ...body, notes: { uploadId: other.uploadId } }).expect(400); // another Tutor's file
    await fetchMedia(w.ann, notes.uploadId).expect(404); // private until published
    await w.tutor.put(`/content/${draft.id}`, { ...body, notes: draft.notes, submit: true }).expect(200);
    await w.admin.post(`/reviews/${draft.id}/decision`, { decision: "Publish" }).expect(200);
    const listed = (await request(app).get("/api/v1/catalog/videos").expect(200)).body.data.items.find((v) => v.id === draft.id);
    expect(listed.notes).toEqual({ uploadId: notes.uploadId, fileName: "closures.md" });
    const file = await fetchMedia(w.ann, notes.uploadId).expect(200);
    expect(file.headers["content-disposition"]).toMatch(/^attachment; filename="closures.md"/);
    expect(file.body.toString()).toContain("A function plus its scope.");
  });

  it("only your own subtitle uploads, one per language; automatic subtitles are not available", async () => {
    const w = await world();
    const mine = await sub(w.tutor, "en");
    const dup = await sub(w.tutor, "en");
    const theirs = await sub(w.tutor2, "hi");
    const body = await fill(w.tutor, video);
    await w.tutor.post("/content", { ...body, subtitles: { mode: "upload", tracks: [{ uploadId: theirs.uploadId }] } }).expect(400);
    await w.tutor.post("/content", { ...body, subtitles: { mode: "upload", tracks: [{ uploadId: mine.uploadId }, { uploadId: dup.uploadId }] } }).expect(400);
    const auto = await w.tutor.post("/content", { ...body, subtitles: { mode: "auto" } }).expect(400);
    expect(auto.body.error.details.subtitles).toMatch(/not available/);
    const none = await w.tutor.post("/content", { ...body, subtitles: { mode: "upload" }, submit: true }).expect(400); // asked for files, gave none
    expect(none.body.error.details.subtitles).toMatch(/at least one/);
  });

  it("a lesson's subtitle follows the same access rule as its video", async () => {
    const w = await world();
    const en = await sub(w.tutor, "en");
    const filled = await fill(w.tutor, course);
    filled.sections[0].lessons[1].subtitles = { tracks: [{ uploadId: en.uploadId }] };
    const submitted = (await w.tutor.post("/content", { ...filled, submit: true }).expect(201)).body.data;
    await w.admin.post(`/reviews/${submitted.id}/assign`, { checkerId: w.checkerId }).expect(200);
    await w.checker.post(`/reviews/${submitted.id}/recommendation`, { recommendation: "Approve", comments: "Clear and accurate content." }).expect(200);
    await w.admin.post(`/reviews/${submitted.id}/decision`, { decision: "Publish" }).expect(200);
    const lesson = (await request(app).get(`/api/v1/catalog/courses/${submitted.id}`)).body.data.sections[0].lessons[1];
    expect(lesson.subtitleTracks).toEqual([{ language: "en", uploadId: en.uploadId, machineTranslated: false, autoGenerated: false }]);
    expect(JSON.parse((await fetchMedia(w.bob, en.uploadId).expect(403)).body.toString()).error.code).toBe("FORBIDDEN");
    await w.bob.post("/learning/enroll", { courseId: submitted.id }).expect(201);
    await fetchMedia(w.bob, en.uploadId).expect(200);
  });
});

describe("thumbnails (M3-FE-1, M8-FE-1)", () => {
  const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]);
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(60)]);
  const putThumb = (agent, type, body) => agent.put("/uploads/thumbnail").set("Content-Type", type).set("x-file-name", "cover.jpg").send(body);

  it("only Tutors upload images, checked by type, real bytes and size", async () => {
    const w = await world();
    await putThumb(w.ann, "image/jpeg", JPEG).expect(403);
    await putThumb(w.tutor, "image/gif", JPEG).expect(415);
    await putThumb(w.tutor, "image/png", JPEG).expect(400); // declared PNG, really JPEG bytes
    await putThumb(w.tutor, "image/jpeg", Buffer.alloc(2 * 1024 * 1024 + 1, 0xff)).expect(413);
    const up = (await putThumb(w.tutor, "image/jpeg", JPEG).expect(201)).body.data;
    expect(up).toMatchObject({ kind: "thumbnail", mimeType: "image/jpeg", sizeBytes: JPEG.length });
    expect((await putThumb(w.tutor, "image/png", PNG).expect(201)).body.data.mimeType).toBe("image/png");
  });

  it("is private until published, then public in the catalog; another Tutor's image cannot be attached", async () => {
    const w = await world();
    const thumb = (await putThumb(w.tutor, "image/jpeg", JPEG).expect(201)).body.data;
    const other = (await putThumb(w.tutor2, "image/jpeg", JPEG).expect(201)).body.data;
    await w.tutor.post("/content", { ...(await fill(w.tutor, video)), thumbnail: { uploadId: other.uploadId } }).expect(400);

    const draft = (await w.tutor.post("/content", { ...(await fill(w.tutor, video)), thumbnail: { uploadId: thumb.uploadId } }).expect(201)).body.data;
    expect(draft.thumbnail).toEqual({ uploadId: thumb.uploadId, mimeType: "image/jpeg" });
    const anonymous = request(app);
    await anonymous.get(`/api/v1/thumbnails/${thumb.uploadId}`).expect(404); // a draft's image is not public
    expect((await fetchMedia(w.tutor, thumb.uploadId).expect(200)).body.equals(JPEG)).toBe(true); // the owner sees it
    await fetchMedia(w.ann, thumb.uploadId).expect(404);

    const sub = await publish(w, { ...video, title: "Thumbnail test video", thumbnail: { uploadId: thumb.uploadId } });
    const img = await anonymous.get(`/api/v1/thumbnails/${thumb.uploadId}`).buffer(true).parse(raw).expect(200);
    expect(img.headers["content-type"]).toBe("image/jpeg");
    expect(img.headers["cache-control"]).toContain("public");
    expect(img.body.equals(JPEG)).toBe(true);
    const listed = (await anonymous.get("/api/v1/catalog/videos").expect(200)).body.data.items.find((v) => v.id === sub.id);
    expect(listed.thumbnailId).toBe(thumb.uploadId);
    await anonymous.get(`/api/v1/thumbnails/${other.uploadId}`).expect(404); // uploaded but not used by published content
    await anonymous.get("/api/v1/thumbnails/not-an-id").expect(404);
  });
});
