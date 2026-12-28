import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { ApiError } from "../src/lib/errors.js";
import { LIMITATION_MESSAGE, createAiTutor } from "../src/lib/ai.js";
import { createCaptionService } from "../src/lib/captions.js";
import { inLanguage } from "../src/lib/replyLanguage.js";
import { createStorage } from "../src/lib/storage.js";
import { brokenWords, inOwnScript, repairCues } from "../src/lib/translate.js";
import { hashPassword } from "../src/lib/security.js";
import { Caption, CaptionBudget, ChatMessage, Content, Enrollment, User } from "../src/models/index.js";
import { TEST_UPLOAD_DIR, fill, translated } from "./helpers.js";

const PASSWORD = "Strong#Pass123";
const VTT = "WEBVTT\n\n00:00.000 --> 00:05.000\nA closure keeps its variables alive\n\n00:50.000 --> 00:55.000\nThis line is far away\n";
let mongod;
let app;
let calls;
let fake;
const config = (over = {}) => loadConfig({ NODE_ENV: "test", JWT_SECRET: "x".repeat(40), UPLOAD_DIR: TEST_UPLOAD_DIR, ASKTUTOR_PER_MINUTE: "4", ...over });
beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  // A fake AI service records what it is sent; the real providers are never called in tests.
  const aiTutor = { configured: true, answer: (input) => fake(input), generate: (input) => fake(input) };
  app = createApp({ config: config(), aiTutor, logger: { error: () => {} } });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  calls = [];
  fake = async (input) => {
    calls.push(input);
    return "A closure is a function that remembers the variables around it.";
  };
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
});

const cookieValue = (res, name) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).find((c) => c.startsWith(`${name}=`))?.split("=")[1];
const makeUser = async (email, roles, extra = {}) => User.create({ name: extra.name ?? email.split("@")[0], email, passwordHash: await hashPassword(PASSWORD), emailVerified: true, roles, ...extra });
async function signIn(email, target = app) {
  const agent = request.agent(target);
  const res = await agent.post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
  const csrf = cookieValue(res, "csrf");
  const call = (method, path, body) => {
    const r = agent[method](`/api/v1${path}`).set("x-csrf-token", csrf);
    return body === undefined ? r : r.send(body);
  };
  return { get: (p) => agent.get(`/api/v1${p}`), post: (p, b) => call("post", p, b ?? {}), put: (p, b) => call("put", p, b), del: (p) => call("delete", p, {}) };
}
async function world() {
  await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
  await makeUser("admin@example.com", ["student", "admin"]);
  const checker = await makeUser("checker@example.com", ["student", "checker"]);
  await makeUser("ann@example.com", ["student"], { name: "Ann Secret-Name" });
  await makeUser("bob@example.com", ["student"]);
  return { tutor: await signIn("tutor@example.com"), admin: await signIn("admin@example.com"), checker: await signIn("checker@example.com"), ann: await signIn("ann@example.com"), bob: await signIn("bob@example.com"), checkerId: String(checker._id) };
}
async function publish(w, body) {
  const sub = (await w.tutor.post("/content", { ...body, submit: true }).expect(201)).body.data;
  await w.admin.post(`/reviews/${sub.id}/assign`, { checkerId: w.checkerId }).expect(200);
  await w.checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Clear and accurate content." }).expect(200);
  await w.admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" }).expect(200);
  return sub.id;
}
async function videoWithSubtitles(w) {
  const en = (await w.tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;
  const body = await fill(w.tutor, { type: "Video", title: "Closures in JavaScript", description: "How closures capture variables, with examples.", categoryId: "javascript" });
  return publish(w, { ...body, subtitles: { mode: "upload", tracks: [{ uploadId: en.uploadId }] } });
}
const course = { type: "Course", title: "Python for Beginners", description: "Learn the basics of Python programming.", categoryId: "python", level: "Beginner", priceMinor: 0, sections: [{ title: "Start", lessons: [{ title: "Hello", isFreePreview: true }, { title: "Variables" }] }] };

describe("AskTutor (M6-FE-1…9)", () => {
  it("answers with the lesson as context, in the chosen language, and keeps the conversation", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    expect((await w.ann.get("/asktutor/status").expect(200)).body.data.available).toBe(true);
    const res = await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "What is a closure?", phrase: "keeps its variables alive", language: "ur", time: 3 }).expect(201);
    expect(res.body.data.items.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(res.body.data.items[1].text).toMatch(/remembers the variables/);
    const [sent] = calls;
    expect(sent.system).toMatch(/Closures in JavaScript/);
    expect(sent.system).toMatch(/A closure keeps its variables alive/); // the transcript around the current moment
    expect(sent.system).not.toMatch(/This line is far away/); // outside ±30 s
    expect(sent.system).toMatch(/Reply in Urdu, the language the student chose/);
    expect(sent.messages.at(-1).content).toContain('"keeps its variables alive"');
    expect(sent.system).toContain("<selected_line>A closure keeps its variables alive</selected_line>"); // the Tutor's text stays out of the student's turn
    expect(JSON.stringify(sent)).not.toMatch(/Secret-Name|ann@example\.com/); // no personal data leaves the server (NFR-16)

    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "And a second question?" }).expect(201);
    expect(calls.at(-1).messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]); // earlier turns are remembered
    const history = (await w.ann.get(`/asktutor/history?lessonId=${id}`).expect(200)).body.data.items;
    expect(history).toHaveLength(4);
    expect((await w.bob.get(`/asktutor/history?lessonId=${id}`).expect(200)).body.data.items).toEqual([]); // private to each student
  });

  it("asks once more when the answer is not in the chosen language, unless the student asked for another", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    const english = "A closure is a function that remembers the variables around it.";
    const urdu = "کلوژر ایک ایسا فنکشن ہے جو اپنے اردگرد کے ویری ایبلز کو یاد رکھتا ہے۔";
    const answers = [english, urdu, english, english];
    fake = async (input) => {
      calls.push(input);
      return answers.shift();
    };
    const ask = async (body) => (await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, ...body }).expect(201)).body.data.items;
    const [asked, replied] = await ask({ question: "What is a closure?", language: "ur" });
    expect(replied.text).toBe(urdu);
    expect(calls).toHaveLength(2);
    expect(calls[1].messages.at(-1).content).toMatch(/Write the whole reply in Urdu/);
    expect(asked.text).toBe("What is a closure?"); // the note to the model is not part of the conversation
    expect((await ask({ question: "Tell me in English", language: "ur" }))[1].text).toBe(english);
    expect(calls).toHaveLength(3);
    expect((await ask({ question: "What is a closure?", language: "en" }))[1].text).toBe(english);
    expect(calls).toHaveLength(4);
  });

  it("knows which language prose is written in, whatever the code in it", () => {
    const code = "```js\nconst numbers = [1, 2, 3]; // a long comment in English about the numbers\n```";
    expect(inLanguage(`کلوژر ایک ایسا فنکشن ہے جو variables یاد رکھتا ہے۔ ${code}`, "ur")).toBe(true);
    expect(inLanguage("Closure aik aisa function hota hai jo variables yaad rakhta hai.", "ur")).toBe(false);
    expect(inLanguage("数组（Array）是一种把多个值存放在一个变量里的数据结构。", "zh")).toBe(true);
    expect(inLanguage("کلوژر ایک ایسا فنکشن ہے جو اپنے ویری ایبلز یاد رکھتا ہے۔", "en")).toBe(false);
  });

  it("validates questions and languages, and follows the lesson's access rule", async () => {
    const w = await world();
    const id = await publish(w, await fill(w.tutor, course));
    const lessons = (await request(app).get(`/api/v1/catalog/courses/${id}`)).body.data.sections[0].lessons;
    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: lessons[0].id, question: "" }).expect(400);
    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: lessons[0].id, question: "x".repeat(501) }).expect(400);
    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: lessons[0].id, question: "Hi", language: "fr" }).expect(400);
    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: lessons[0].id, question: "About the free preview?" }).expect(201);
    expect((await w.ann.post("/asktutor/messages", { courseId: id, lessonId: lessons[1].id, question: "Locked lesson?" }).expect(403)).body.error.code).toBe("FORBIDDEN");
    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: "nope", question: "Missing?" }).expect(404);
    await request(app).get("/api/v1/asktutor/status").expect(401);
    expect(calls).toHaveLength(1);
  });

  it("a refusal or failure shows the limitation message and stores nothing", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    fake = async () => {
      throw new ApiError(502, "AI_LIMITATION", LIMITATION_MESSAGE);
    };
    const res = await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "Something" }).expect(502);
    expect(res.body.error).toMatchObject({ code: "AI_LIMITATION", message: LIMITATION_MESSAGE });
    expect(await ChatMessage.countDocuments()).toBe(0);
  });

  it("only the asker rates an answer, with a supported rating", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    const answer = (await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "Q?" }).expect(201)).body.data.items[1];
    await w.ann.put(`/asktutor/messages/${answer.id}/rating`, { rating: "great" }).expect(400);
    await w.bob.put(`/asktutor/messages/${answer.id}/rating`, { rating: "helpful" }).expect(404);
    expect((await w.ann.put(`/asktutor/messages/${answer.id}/rating`, { rating: "helpful" }).expect(200)).body.data.rating).toBe("helpful");
  });

  it("limits how often one user can ask", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    // Rejected before the AI call, so these do not use up the quota.
    for (let i = 0; i < 3; i += 1) await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "" }).expect(400);
    for (let i = 0; i < 4; i += 1) await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: `Q${i}` }).expect(201);
    expect((await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "One too many" }).expect(429)).body.error.code).toBe("RATE_LIMITED");
    await w.bob.post("/asktutor/messages", { courseId: id, lessonId: id, question: "Bob is separate" }).expect(201);
    // A second try for the language counts too: with the limit reached, the first answer is returned as it is.
    fake = async (input) => {
      calls.push(input);
      return "An answer in English although Urdu was chosen by the student.";
    };
    const before = calls.length;
    await w.bob.post("/asktutor/messages", { courseId: id, lessonId: id, question: "Q", language: "ur" }).expect(201); // two calls: 3 of 4 used
    await w.bob.post("/asktutor/messages", { courseId: id, lessonId: id, question: "Q", language: "ur" }).expect(201); // the last one
    expect(calls.length - before).toBe(3);
  });

  it("without an AI key the service says it is not set up", async () => {
    expect(createAiTutor(config()).configured).toBe(false);
    expect(createAiTutor(config({ GEMINI_API_KEY: "k" })).provider).toBe("gemini");
    const bare = createApp({ config: config(), logger: { error: () => {} } });
    await makeUser("solo@example.com", ["student"]);
    const solo = await signIn("solo@example.com", bare);
    expect((await solo.get("/asktutor/status").expect(200)).body.data.available).toBe(false);
    expect((await solo.post("/asktutor/messages", { courseId: "a".repeat(24), lessonId: "a".repeat(24), question: "Hello?" }).expect(503)).body.error.code).toBe("AI_UNAVAILABLE");
  });
});

describe("Gemini adapter (SI-04, D9)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (text) => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] });
  const refuse = (status, code) => Response.json({ error: { status: code } }, { status });
  /** Answers with `replies` in turn, and records which model was asked. */
  const service = (replies, over = {}) => {
    const asked = [];
    vi.stubGlobal("fetch", async (url) => {
      asked.push(/models\/([^:]+):/.exec(url)[1]);
      return replies.shift();
    });
    return { asked, ask: () => createAiTutor(config({ GEMINI_API_KEY: "k", ...over })).answer({ system: "s", messages: [{ role: "user", content: "q" }] }) };
  };

  it("asks another model when the first is overloaded, and the first once more at the end", async () => {
    const busy = service([refuse(503, "UNAVAILABLE"), answer("from the second")]);
    await expect(busy.ask()).resolves.toBe("from the second");
    expect(busy.asked).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);

    const all = service([refuse(503), refuse(429), refuse(404), refuse(503)]);
    await expect(all.ask()).rejects.toMatchObject({ code: "AI_LIMITATION", providerStatus: 503 });
    expect(all.asked).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.5-flash-lite"]);
  });

  it("asks the next model as well when the first one hangs, and gives up at the time limit", async () => {
    const asked = [];
    let answers = true;
    vi.stubGlobal("fetch", (url, { signal }) => {
      asked.push(/models\/([^:]+):/.exec(url)[1]);
      if (answers && asked.length === 2) return Promise.resolve(answer("from the second"));
      return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    });
    const tutor = createAiTutor(config({ GEMINI_API_KEY: "k", AI_TIMEOUT_MS: "500" }));
    const ask = () => tutor.answer({ system: "s", messages: [{ role: "user", content: "q" }] });
    await expect(ask()).resolves.toBe("from the second");
    expect(asked).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
    answers = false;
    asked.length = 0;
    await expect(ask()).rejects.toMatchObject({ code: "AI_LIMITATION", providerStatus: 504 }); // captions pause instead of blaming the lesson
    expect(asked).toHaveLength(4);
  });

  it("does not repeat a wrong key or a blocked answer, and works without fallbacks", async () => {
    const wrongKey = service([refuse(403, "PERMISSION_DENIED")]);
    await expect(wrongKey.ask()).rejects.toMatchObject({ providerStatus: 403 });
    expect(wrongKey.asked).toHaveLength(1);
    const blocked = service([Response.json({ promptFeedback: { blockReason: "SAFETY" } })]);
    await expect(blocked.ask()).rejects.toMatchObject({ code: "AI_LIMITATION", providerStatus: null });
    expect(blocked.asked).toHaveLength(1);
    const alone = service([refuse(503), answer("second try")], { GEMINI_FALLBACK_MODELS: "none" });
    await expect(alone.ask()).resolves.toBe("second try");
    expect(alone.asked).toEqual(["gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]);
  });
});

describe("subtitle translation (M7-FE-3)", () => {
  const translateTo = (agent, uploadId, language) => agent.post(`/uploads/subtitle/${uploadId}/translate`, { language });

  it("translates the Tutor's own track, keeps the timings, and stores it as a new subtitle upload", async () => {
    const w = await world();
    const en = (await w.tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").set("x-file-name", "closures.vtt").send(VTT).expect(201)).body.data;
    fake = async (input) => {
      calls.push(input);
      return JSON.stringify(JSON.parse(input.messages[0].content).map((line) => `اردو میں ترجمہ: ${line} --> \n\n injected`));
    };
    const res = (await translateTo(w.tutor, en.uploadId, "ur").expect(201)).body.data;
    expect(res).toMatchObject({ kind: "subtitle", language: "ur", name: "closures.ur.vtt", translatedFrom: "en", cues: 2 });
    expect(calls[0].json).toBe(true);
    expect(calls[0].system).toMatch(/from English into Urdu/);
    expect(JSON.parse(calls[0].messages[0].content)).toEqual(["A closure keeps its variables alive", "This line is far away"]);

    // The new track can be used in a submission like an uploaded one, and its text is safe WebVTT.
    const id = await publish(w, { ...(await fill(w.tutor, { type: "Video", title: "Closures in JavaScript", description: "How closures capture variables, with examples.", categoryId: "javascript" })), subtitles: { mode: "upload", tracks: [{ uploadId: en.uploadId }, { uploadId: res.uploadId }] } });
    const vtt = (await w.ann.get(`/media/${res.uploadId}`).buffer(true).parse((r, cb) => { let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => cb(null, d)); }).expect(200)).body;
    expect(vtt).toBe("WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nاردو میں ترجمہ: A closure keeps its variables alive →\ninjected\n\n00:00:50.000 --> 00:00:55.000\nاردو میں ترجمہ: This line is far away →\ninjected\n");
    expect(id).toBeTruthy();
  });

  it("rejects other people's files, the same language, unsupported languages and incomplete translations", async () => {
    const w = await world();
    await makeUser("tutor2@example.com", ["student", "tutor"], { tutorId: "t-two" });
    const other = await signIn("tutor2@example.com");
    const en = (await w.tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;
    await translateTo(w.ann, en.uploadId, "ur").expect(403); // not a Tutor
    await translateTo(other, en.uploadId, "ur").expect(404); // not theirs
    await translateTo(w.tutor, en.uploadId, "en").expect(400);
    await translateTo(w.tutor, en.uploadId, "fr").expect(400);
    await translateTo(w.tutor, "not-an-id", "ur").expect(404);
    expect(calls).toHaveLength(0);
    fake = async () => JSON.stringify(["only one line"]);
    expect((await translateTo(w.tutor, en.uploadId, "ur").expect(502)).body.error.code).toBe("AI_LIMITATION");
  });

  it("reuses an earlier translation, and charges a daily budget in subtitle lines before calling the AI", async () => {
    const budgetApp = createApp({ config: config({ TRANSLATE_CUES_PER_DAY: "3" }), aiTutor: { configured: true, answer: (i) => fake(i), generate: (i) => fake(i) }, logger: { error: () => {} } });
    await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const tutor = await signIn("tutor@example.com", budgetApp);
    const en = (await tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;
    fake = async (input) => {
      calls.push(input);
      return JSON.stringify(translated(input));
    };
    const first = (await translateTo(tutor, en.uploadId, "ur").expect(201)).body.data;
    const again = (await translateTo(tutor, en.uploadId, "ur").expect(200)).body.data;
    expect(again).toMatchObject({ uploadId: first.uploadId, reused: true });
    expect(calls).toHaveLength(1);
    // 2 lines used of 3: another 2-line translation is over budget and never reaches the AI.
    expect((await translateTo(tutor, en.uploadId, "hi").expect(429)).body.error.code).toBe("RATE_LIMITED");
    expect(calls).toHaveLength(1);
  });

  it("says translation is not set up when there is no AI key", async () => {
    const plain = createApp({ config: config(), logger: { error: () => {} } });
    await makeUser("tutor@example.com", ["student", "tutor"], { tutorId: "t-one" });
    const tutor = await signIn("tutor@example.com", plain);
    const en = (await tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;
    expect((await translateTo(tutor, en.uploadId, "ur").expect(503)).body.error.code).toBe("AI_UNAVAILABLE");
  });
});

describe("AskTutor general chats and platform recommendations (M6-FE-5, M6-FE-8)", () => {
  it("starts titled chats, remembers them, recommends published content as links, and keeps each chat private", async () => {
    const w = await world();
    const videoId = await videoWithSubtitles(w);
    const first = (await w.ann.post("/asktutor/chat", { question: "Which course should I start with to learn closures?", language: "en" }).expect(201)).body.data;
    expect(first.thread.title).toBe("Which course should I start with to learn closures?");
    expect(first.items.map((m) => m.role)).toEqual(["user", "assistant"]);
    // The model is given the published catalog as markdown links, and told to link only those.
    expect(calls[0].system).toContain(`[Closures in JavaScript](/videos/${videoId})`);
    expect(calls[0].system).toMatch(/Never invent courses, videos or links/);
    expect(JSON.stringify(calls[0])).not.toMatch(/Secret-Name|ann@example.com/);

    await w.ann.post("/asktutor/chat", { threadId: first.thread.id, question: "And after that?" }).expect(201);
    expect(calls[1].messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    const threads = (await w.ann.get("/asktutor/threads").expect(200)).body.data.items;
    expect(threads.map((t) => t.id)).toEqual([first.thread.id]);
    expect((await w.ann.get(`/asktutor/threads/${first.thread.id}/messages`).expect(200)).body.data.items).toHaveLength(4);
    // General chats are not lesson chats, and nobody else can read, continue or delete them.
    expect((await w.ann.get("/asktutor/conversations").expect(200)).body.data.items).toEqual([]);
    await w.bob.get(`/asktutor/threads/${first.thread.id}/messages`).expect(404);
    await w.bob.post("/asktutor/chat", { threadId: first.thread.id, question: "Hijack?" }).expect(404);
    await w.bob.del(`/asktutor/threads/${first.thread.id}`).expect(404);
    await w.ann.post("/asktutor/chat", { question: " " }).expect(400);

    await w.ann.del(`/asktutor/threads/${first.thread.id}`).expect(200);
    expect((await w.ann.get("/asktutor/threads").expect(200)).body.data.items).toEqual([]);
    expect(await ChatMessage.countDocuments({ threadId: { $ne: null } })).toBe(0);
  });

  it("lesson answers can recommend platform content too", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    const courseId = await publish(w, await fill(w.tutor, course));
    await w.ann.post("/asktutor/messages", { courseId: id, lessonId: id, question: "What should I learn next?" }).expect(201);
    expect(calls[0].system).toContain(`[Python for Beginners](/courses/${courseId}): Course, Python, Beginner, free`);
  });
});

describe("automatic captions (owner's request, 2026-12-28)", () => {
  const echo = async (input) => {
    calls.push(input);
    return JSON.stringify(translated(input));
  };

  it("translates a published video's subtitles once into a missing language and serves them to every viewer", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    fake = echo;
    const first = (await w.ann.get(`/captions/${id}?language=ur`).expect(200)).body.data;
    expect(first).toMatchObject({ language: "ur", sourceLanguage: "en", machineTranslated: true });
    expect(first.cues.map((c) => c.text)).toEqual(["اردو میں ترجمہ: A closure keeps its variables alive", "اردو میں ترجمہ: This line is far away"]);
    expect(calls[0].system).toMatch(/from English into Urdu/);
    const made = calls.length;
    expect((await w.bob.get(`/captions/${id}?language=ur`).expect(200)).body.data.cues).toEqual(first.cues);
    expect(calls.length).toBe(made); // saved once, not translated again
    expect((await w.ann.get(`/captions/${id}?language=en`).expect(200)).body.data).toMatchObject({ language: "en", cues: null }); // the Tutor's own track
    await w.ann.get(`/captions/${id}?language=fr`).expect(400);
    await w.ann.get("/captions/not-an-id?language=ur").expect(404);
    await request(app).get(`/api/v1/captions/${id}?language=ur`).expect(401);
  });

  it("fills every missing language for published content in one background pass", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    fake = echo;
    await app.locals.captions.fill();
    expect((await Caption.find({ contentId: id })).map((c) => c.language).sort()).toEqual(["bn", "hi", "ur", "zh"]);
    const made = calls.length;
    await app.locals.captions.fill(); // nothing left to make
    expect(calls.length).toBe(made);
  });

  it("serves a course lesson's captions only to enrolled students, except for a free preview", async () => {
    const w = await world();
    const filled = await fill(w.tutor, course);
    for (const lesson of filled.sections[0].lessons) {
      const en = (await w.tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;
      lesson.subtitles = { mode: "upload", tracks: [{ uploadId: en.uploadId }] };
    }
    const id = await publish(w, filled);
    const [preview, locked] = (await Content.findById(id)).sections[0].lessons;
    fake = echo;
    await w.ann.get(`/captions/${id}?language=ur&lessonId=${preview.id}`).expect(200);
    await w.ann.get(`/captions/${id}?language=ur&lessonId=${locked.id}`).expect(403);
    await w.ann.get(`/captions/${id}?language=ur&lessonId=unknown`).expect(404);
    await Enrollment.create({ userId: (await User.findOne({ email: "ann@example.com" }))._id, courseId: id });
    await w.ann.get(`/captions/${id}?language=ur&lessonId=${locked.id}`).expect(200);
    await w.bob.get(`/captions/${id}?language=ur&lessonId=${locked.id}`).expect(403); // saved captions are protected too
  });

  it("does not serve captions for unpublished content, and reports a busy AI service", async () => {
    const w = await world();
    const en = (await w.tutor.put("/uploads/subtitle?language=en").set("Content-Type", "text/vtt").send(VTT).expect(201)).body.data;
    const body = await fill(w.tutor, { type: "Video", title: "Closures in JavaScript", description: "How closures capture variables, with examples.", categoryId: "javascript" });
    const draft = (await w.tutor.post("/content", { ...body, subtitles: { mode: "upload", tracks: [{ uploadId: en.uploadId }] } }).expect(201)).body.data;
    await w.ann.get(`/captions/${draft.id}?language=ur`).expect(404);
    const id = await videoWithSubtitles(w);
    let asked = 0;
    fake = async () => {
      asked += 1;
      return "not json";
    };
    expect((await w.ann.get(`/captions/${id}?language=hi`).expect(502)).body.error.code).toBe("AI_LIMITATION");
    await w.bob.get(`/captions/${id}?language=hi`).expect(502);
    expect(asked).toBe(2); // tried twice; a track that just failed is not sent to the AI service again straight away
  });

  it("only reports what is ready when asked for saved captions", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    fake = echo;
    expect((await w.ann.get(`/captions/${id}?language=ur&saved=1`).expect(200)).body.data).toEqual({ language: "ur", cues: null });
    expect(calls).toHaveLength(0);
    await w.ann.get(`/captions/${id}?language=ur`).expect(200);
    expect((await w.bob.get(`/captions/${id}?language=ur&saved=1`).expect(200)).body.data.cues).toHaveLength(2);
  });

  it("asks again for lines with words in two alphabets, also in captions that are already saved", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    const good = { "A closure keeps its variables alive": "یہ closure ہے", "This line is far away": "یہ لائن دور ہے" };
    let broken = true;
    fake = async (input) => {
      calls.push(input);
      const lines = JSON.parse(input.messages[0].content);
      const first = broken && lines.length === 2;
      return JSON.stringify(lines.map((line, i) => (first && i === 0 ? "یہ پrogram ہے" : (good[line] ?? line))));
    };
    const cues = (await w.ann.get(`/captions/${id}?language=ur`).expect(200)).body.data.cues;
    expect(cues.map((c) => c.text)).toEqual(Object.values(good));
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1].messages[0].content)).toEqual(["A closure keeps its variables alive"]); // only the broken line

    broken = false;
    await Caption.updateOne({ contentId: id, language: "ur" }, { $set: { "cues.1.text": "اگਲے لائن" } }); // saved before the check existed
    await app.locals.captions.fill();
    const after = await Caption.findOne({ contentId: id, language: "ur" });
    expect(after.cues.map((c) => c.text)).toEqual(Object.values(good));
    expect(after.repairs).toBe(1);
  });

  it("asks again for a single line that stayed in Latin letters, also in captions that are already saved", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    const urdu = ["ایک closure اپنے variables کو ہمیشہ زندہ رکھتا ہے", "یہ لائن بہت دور ہے"];
    const lines = ["A closure keeps its variables alive", "This line is far away"];
    fake = async (input) => {
      calls.push(input);
      const asked = JSON.parse(input.messages[0].content);
      return JSON.stringify(asked.map((line) => (asked.length === 2 && line === lines[0] ? line : urdu[lines.indexOf(line)])));
    };
    expect((await w.ann.get(`/captions/${id}?language=ur`).expect(200)).body.data.cues.map((c) => c.text)).toEqual(urdu);
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1].messages[0].content)).toEqual([lines[0]]); // only the line that was left

    await Caption.updateOne({ contentId: id, language: "ur" }, { $set: { "cues.1.text": "Yeh line bohat door hai" } }); // saved before the check existed
    await app.locals.captions.fill();
    const after = await Caption.findOne({ contentId: id, language: "ur" });
    expect(after.cues.map((c) => c.text)).toEqual(urdu);
    expect(after.repairs).toBe(1);

    // Roman letters with an Urdu full stop are still Roman letters (seen with the real AI).
    const roman = [{ text: lines[0] }, { text: urdu[1] }];
    const answer = (text) => repairCues({ aiTutor: { generate: async (input) => (calls.push(input), JSON.stringify([text])) }, cues: roman, translated: roman, from: "en", to: "ur" });
    expect(await answer("Closure apne variables ko zinda rakhta hai۔")).toEqual(roman);
    expect(calls.at(-1).system).toMatch(/technical terms in the Urdu script too/);
    expect((await answer(urdu[0])).map((c) => c.text)).toEqual(urdu);

    // Code and short names may stay as they are.
    calls.length = 0;
    await Caption.updateOne({ contentId: id, language: "ur" }, { $set: { "cues.1.text": "Python pandas DataFrame" } });
    await app.locals.captions.fill();
    expect(calls).toHaveLength(0);
  });

  it("asks once more when a line is missing from the translation or it is in Roman letters", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    const good = echo;
    fake = async (input) => (calls.length ? good(input) : (calls.push(input), JSON.stringify(["both lines joined"])));
    const { cues } = (await w.ann.get(`/captions/${id}?language=hi`).expect(200)).body.data;
    expect(cues).toHaveLength(2);
    expect(calls).toHaveLength(2);
    expect(calls[1].system).toMatch(/return exactly 2 strings/);

    // A line repaired for broken words may not come back in Roman letters either.
    const kept = [{ text: "اگਲے لائن دیکھیں" }, { text: "یہ لائن دور ہے" }];
    expect(await repairCues({ aiTutor: { generate: async () => JSON.stringify(["Agli line dekhein"]) }, cues: kept, translated: kept, from: "en", to: "ur" })).toEqual(kept);

    // Spelled out in Roman letters: the same, and it never reaches a viewer (found while recording the demo, 2026-12-28).
    calls.length = 0;
    const roman = ["Ek closure apne variables ko zinda rakhta hai", "Yeh line bohat door hai"];
    const urdu = ["ایک closure اپنے variables کو زندہ رکھتا ہے", "یہ لائن بہت دور ہے"];
    fake = async (input) => JSON.stringify(calls.push(input) === 1 ? roman : urdu);
    expect((await w.ann.get(`/captions/${id}?language=ur`).expect(200)).body.data.cues.map((c) => c.text)).toEqual(urdu);
    expect(calls).toHaveLength(2);
    expect(calls[0].system).toMatch(/every Urdu word in the Urdu script, never in Latin letters/); // said before anything went wrong
    expect(calls[1].system).toMatch(/never in Latin letters/);

    // Saved before the check existed: not served as ready, and made again.
    await Caption.updateOne({ contentId: id, language: "ur" }, { $set: { "cues.0.text": roman[0], "cues.1.text": roman[1] } });
    expect((await w.bob.get(`/captions/${id}?language=ur&saved=1`).expect(200)).body.data.cues).toBeNull();
    await app.locals.captions.fill();
    expect((await Caption.findOne({ contentId: id, language: "ur" })).cues.map((c) => c.text)).toEqual(urdu);

    // Roman letters twice: nothing is saved.
    fake = async () => JSON.stringify(["Yeh do lines ka tarjuma hai jo Roman mein hai", "Yeh line bohat door hai"]);
    await Caption.deleteMany({ contentId: id });
    expect((await w.ann.get(`/captions/${id}?language=hi`).expect(502)).body.error.message).toMatch(/wrong script/);
  });

  it("tells broken words from normal ones", () => {
    expect(brokenWords("PHP میں for لوپ، $x === 5", "ur")).toEqual([]);
    expect(brokenWords("پrograms اور اگਲے", "ur")).toHaveLength(2);
    expect(brokenWords("इस loop में list है।", "hi")).toEqual([]);
    expect(brokenWords("使用Python编写代码", "zh")).toEqual([]);
    expect(brokenWords("使用пример", "zh")).toHaveLength(1);
    expect(brokenWords("Any text", "en")).toEqual([]);
    // A whole track in the wrong script, checked in one pass whatever the text holds.
    expect(inOwnScript([{ text: "Yeh ek poori line Roman mein hai" }], "ur")).toBe(false);
    expect(inOwnScript([{ text: "PHP میں for لوپ دہراتا ہے" }], "ur")).toBe(true);
    const started = performance.now();
    expect(inOwnScript([{ text: "](a".repeat(60_000) }], "hi")).toBe(false);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("goes on after one bad track, but stops when the AI service itself refuses", async () => {
    const w = await world();
    await videoWithSubtitles(w);
    const good = echo;
    fake = async (input) => (/into Urdu/.test(input.system) ? "not json" : good(input));
    await app.locals.captions.fill();
    expect((await Caption.find({ "cues.0": { $exists: true } })).map((c) => c.language).sort()).toEqual(["bn", "hi", "zh"]);

    await Caption.deleteMany({});
    let asked = 0;
    const refused = async () => {
      asked += 1;
      throw Object.assign(new ApiError(502, "AI_LIMITATION", LIMITATION_MESSAGE), { providerStatus: 429 });
    };
    const limited = createApp({ config: config(), aiTutor: { configured: true, answer: refused, generate: refused }, logger: { error: () => {} } });
    await limited.locals.captions.fill();
    await limited.locals.captions.fill();
    expect(asked).toBe(1); // paused, not hammered
    expect(await Caption.countDocuments()).toBe(0); // a busy service is not held against the track

    for (let n = 0; n < 4; n += 1) await videoWithSubtitles(w);
    fake = async () => "not json";
    await app.locals.captions.fill();
    expect(new Set((await Caption.find()).map((c) => String(c.contentId))).size).toBe(3); // nothing works: it stops instead of trying all five videos
  });

  it("goes on by itself after the AI service was busy, with Urdu for every lesson first", async () => {
    const w = await world();
    await videoWithSubtitles(w);
    await videoWithSubtitles(w);
    const good = echo;
    const order = [];
    let refuse = 2;
    const generate = async (input) => {
      if (refuse-- > 0) throw Object.assign(new ApiError(502, "AI_LIMITATION", LIMITATION_MESSAGE), { providerStatus: 503 });
      order.push(/into (\w+)/.exec(input.system)[1]);
      return good(input);
    };
    const service = createCaptionService({ config: config(), storage: createStorage(config()), aiTutor: { configured: true, generate }, logger: { error: () => {} }, pausesMs: [30, 60], paceMs: 0 });
    await service.fill();
    expect(await Caption.countDocuments()).toBe(0);
    await expect.poll(() => Caption.countDocuments(), { timeout: 5000 }).toBe(8);
    expect(order.slice(0, 2)).toEqual(["Urdu", "Urdu"]);
  });

  it("keeps to the platform's and the viewer's daily limits", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    fake = echo;
    const ai = { configured: true, answer: (i) => fake(i), generate: (i) => fake(i) };
    const capped = createApp({ config: config({ CAPTION_CALLS_PER_DAY: "2" }), aiTutor: ai, logger: { error: () => {} } });
    await capped.locals.captions.fill();
    expect(calls).toHaveLength(2);
    expect(await Caption.countDocuments()).toBe(2);
    const off = createApp({ config: config({ CAPTION_CALLS_PER_DAY: "0" }), aiTutor: ai, logger: { error: () => {} } });
    await off.locals.captions.fill();
    expect(calls).toHaveLength(2);

    await Promise.all([Caption.deleteMany({}), CaptionBudget.deleteMany({})]);
    const one = createApp({ config: config({ CAPTIONS_PER_USER_PER_DAY: "1" }), aiTutor: ai, logger: { error: () => {} } });
    const ann = await signIn("ann@example.com", one);
    await ann.get(`/captions/${id}?language=ur`).expect(200);
    expect((await ann.get(`/captions/${id}?language=hi`).expect(429)).body.error.code).toBe("RATE_LIMITED");
    await ann.get(`/captions/${id}?language=ur`).expect(200); // ready captions are never limited
  });

  it("deletes a Tutor's captions with the account", async () => {
    const w = await world();
    const id = await videoWithSubtitles(w);
    fake = echo;
    await w.ann.get(`/captions/${id}?language=ur`).expect(200);
    await w.admin.del(`/content/${id}`).expect(400); // an Admin's removal needs a reason
    await Content.updateOne({ _id: id }, { status: "Removed" });
    const res = await request(app).post("/api/v1/auth/login").send({ email: "tutor@example.com", password: PASSWORD });
    const cookies = res.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
    await request(app).delete("/api/v1/account").set("Cookie", cookies).set("x-csrf-token", cookieValue(res, "csrf")).send({ password: PASSWORD }).expect(200);
    expect(await Caption.countDocuments()).toBe(0);
  });
});
