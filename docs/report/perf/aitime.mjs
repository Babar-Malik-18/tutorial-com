// NFR-10: AskTutor response time with the real AI provider. Runs the API on an in-memory MongoDB, publishes a small
// course through the API, then asks representative questions one at a time and reports P50/P95; failures are counted apart.
import mongoose from "/app/node_modules/mongoose/index.js";
import { MongoMemoryServer } from "/app/node_modules/mongodb-memory-server/index.js";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "/app/src/app.js";
import { loadConfig } from "/app/src/config.js";
import { seedDemoUsers } from "/app/src/seed.js";

const mongod = await MongoMemoryServer.create();
await mongoose.connect(mongod.getUri());
const config = loadConfig({
  NODE_ENV: "test", JWT_SECRET: "ai-timing-only-".repeat(3), WEB_ORIGIN: "http://localhost:3100", PORT: "4100",
  UPLOAD_DIR: mkdtempSync(path.join(os.tmpdir(), "tcom-ai-")), GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  ASKTUTOR_PER_MINUTE: "100", ASKTUTOR_PER_DAY: "1000",
});
if (!config.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
await seedDemoUsers("test");
const server = createApp({ config, logger: { error: () => {}, info: () => {}, warn: () => {} } }).listen(4100);
const BASE = "http://localhost:4100/api/v1";

function client() {
  const jar = new Map();
  const call = async (method, p, body, headers = {}) => {
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(`${BASE}${p}`, { method, headers: { origin: "http://localhost:3100", cookie, "x-csrf-token": jar.get("csrf") ?? "", ...(body instanceof Uint8Array ? {} : { "content-type": "application/json" }), ...headers }, body: body instanceof Uint8Array ? body : body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  };
  return { call, login: (email) => call("POST", "/auth/login", { email, password: "Demo#Pass123" }) };
}

const webm = new Uint8Array(36); webm.set([0x1a, 0x45, 0xdf, 0xa3]);
const tutor = client(); await tutor.login("tutor@demo.tutorial.com");
const up = async (name) => (await tutor.call("PUT", "/uploads/video", webm, { "content-type": "video/webm", "x-file-name": name, "x-duration-sec": "600" })).data.data;
const sub = await tutor.call("POST", "/content", { type: "Course", title: "Python for beginners", description: "Variables, loops, functions and lists in Python, for complete beginners.", categoryId: "python", level: "Beginner", priceMinor: 0, sections: [{ title: "Basics", lessons: [{ title: "Loops and functions in Python", isFreePreview: true, file: await up("loops.webm") }] }], submit: true });
const id = sub.data.data.id;
const admin = client(); await admin.login("admin@demo.tutorial.com");
const pub = await admin.call("POST", `/reviews/${id}/decision`, { decision: "Publish", note: "Published for the AI timing test." });
if (pub.status !== 200) throw new Error(`publish ${pub.status} ${JSON.stringify(pub.data)}`);
const course = (await admin.call("GET", `/catalog/courses/${id}`)).data.data;
const lessonId = course.sections[0].lessons[0].id;

const student = client(); await student.login("student@demo.tutorial.com");
await student.call("POST", "/learning/enroll", { courseId: id });
const questions = [
  ["en", "What is the difference between a for loop and a while loop?"], ["en", "How do I write a function that returns two values?"],
  ["en", "Why does my loop run forever?"], ["en", "What does the range function do?"], ["en", "Explain list comprehensions simply."],
  ["en", "When should I use a dictionary instead of a list?"], ["en", "What is a default argument in a function?"],
  ["en", "How do I stop a loop early?"], ["en", "What does 'return' do in a function?"], ["en", "Can you give a small example of recursion?"],
  ["en", "What is the difference between print and return?"], ["en", "How do I loop over a list with its index?"],
  ["en", "What is a variable's scope?"], ["en", "Recommend what I should learn after loops."], ["en", "What is an off-by-one error?"],
  ["ur", "for loop اور while loop میں کیا فرق ہے؟"], ["hi", "फ़ंक्शन क्या होता है?"], ["zh", "什么是列表推导式？"],
  ["en", "How do I read input from the user?"], ["en", "Explain the break and continue statements."],
];
const times = []; const failures = [];
for (const [language, question] of questions) {
  const t0 = performance.now();
  const r = await student.call("POST", "/asktutor/messages", { courseId: id, lessonId, question, language, time: 30 });
  const ms = performance.now() - t0;
  if (r.status === 200 || r.status === 201) times.push(ms); else failures.push(`${r.status} ${r.data?.error?.code ?? ""}`);
  console.log(`${language} ${r.status} ${Math.round(ms)} ms`);
  await new Promise((res) => setTimeout(res, 7000)); // stay under the provider's free-tier rate
}
times.sort((a, b) => a - b);
const q = (p) => Math.round(times[Math.min(times.length - 1, Math.ceil(p * times.length) - 1)] ?? NaN);
console.log(`AI RESULT model=${config.GEMINI_MODEL} answered=${times.length}/${questions.length} p50=${q(0.5)}ms p95=${q(0.95)}ms max=${Math.round(times.at(-1) ?? NaN)}ms failures=${JSON.stringify(failures)}`);
server.close(); await mongoose.disconnect(); await mongod.stop(); process.exit(0);
