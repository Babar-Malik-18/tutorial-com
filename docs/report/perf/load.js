// k6 load test for NFR-07 / NFR-24 (100 concurrent users) and media starts (NFR-09), through the web app's /api/v1 relay.
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate } from "k6/metrics";
import exec from "k6/execution";

const BASE = __ENV.BASE ?? "http://localhost:3100/api/v1";
const PASSWORD = "Demo#Pass123";
const commentsPosted = new Counter("comments_posted");
const mediaStart = new Rate("media_start_ok");

export const options = {
  noCookiesReset: true, // a browser keeps its sign-in cookies between page visits
  scenarios: {
    users: { executor: "ramping-vus", startVUs: 0, stages: [{ duration: "30s", target: 100 }, { duration: "2m", target: 100 }, { duration: "15s", target: 0 }], gracefulRampDown: "10s" },
  },
  thresholds: {
    "http_req_duration{kind:api}": ["p(95)<2500"],
    checks: ["rate>0.99"],
    media_start_ok: ["rate>0.99"],
  },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

const json = (body) => ({ headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
function csrfOf(jar) {
  return jar.cookiesForURL(BASE).csrf?.[0] ?? "";
}
function signIn(email) {
  const jar = http.cookieJar();
  const res = http.post(`${BASE}/auth/login`, JSON.stringify({ email, password: PASSWORD }), { headers: { "content-type": "application/json" }, tags: { kind: "auth" } });
  if (res.status !== 200) throw new Error(`login ${email}: ${res.status} ${res.body}`);
  return { csrf: csrfOf(jar) };
}
const send = (method, path, body, csrf, tags = { kind: "api" }) => http.request(method, `${BASE}${path}`, body === undefined ? null : JSON.stringify(body), { headers: { "content-type": "application/json", "x-csrf-token": csrf }, tags });

// A tiny WebM (EBML) header: enough for the API's format check.
function webm() {
  const bytes = new Uint8Array(36);
  bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
  return bytes.buffer;
}

export function setup() {
  const tutor = signIn("tutor@demo.tutorial.com");
  const up = (name) => {
    const r = http.put(`${BASE}/uploads/video`, webm(), { headers: { "content-type": "video/webm", "x-file-name": name, "x-duration-sec": "60", "x-csrf-token": tutor.csrf } });
    if (r.status !== 201) throw new Error(`upload: ${r.status} ${r.body}`);
    return r.json().data;
  };
  const body = {
    type: "Course", title: "Load test course", description: "A course published for the load test.", categoryId: "python", level: "Beginner", priceMinor: 0,
    sections: [{ title: "Basics", lessons: [{ title: "Lesson one", isFreePreview: true, file: up("one.webm") }, { title: "Lesson two", file: up("two.webm") }] }],
    submit: true,
  };
  const sub = send("POST", "/content", body, tutor.csrf);
  if (sub.status !== 201) throw new Error(`content: ${sub.status} ${sub.body}`);
  const id = sub.json().data.id;
  http.cookieJar().clear(BASE);
  const admin = signIn("admin@demo.tutorial.com");
  const checkerId = http.get(`${BASE}/reviews/checkers`).json().data.items.find((c) => c.name === "Demo Content Checker").id;
  send("POST", `/reviews/${id}/assign`, { checkerId }, admin.csrf);
  http.cookieJar().clear(BASE);
  const checker = signIn("checker@demo.tutorial.com");
  send("POST", `/reviews/${id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear for learners." }, checker.csrf);
  http.cookieJar().clear(BASE);
  const admin2 = signIn("admin@demo.tutorial.com");
  const pub = send("POST", `/reviews/${id}/decision`, { decision: "Publish" }, admin2.csrf);
  if (pub.status !== 200) throw new Error(`publish: ${pub.status} ${pub.body}`);
  const course = http.get(`${BASE}/catalog/courses/${id}`).json().data;
  const lessons = course.sections.flatMap((s) => s.lessons);
  http.cookieJar().clear(BASE);
  // One tag for the whole run: k6 loads this script separately in every VU and in teardown.
  return { id, tag: `load-${Date.now()}`, lessons: lessons.map((l) => ({ id: l.id, videoId: l.videoId ?? l.file?.uploadId })) };
}

let session = null;
export default function (data) {
  if (!session) session = signIn("student@demo.tutorial.com");
  const lesson = data.lessons[exec.vu.iterationInScenario % data.lessons.length];
  const ok = (res, name) => check(res, { [name]: (r) => r.status >= 200 && r.status < 300 });

  ok(http.get(`${BASE}/catalog/courses`, { tags: { kind: "api", name: "catalog" } }), "catalog");
  ok(http.get(`${BASE}/catalog/suggest?q=load`, { tags: { kind: "api", name: "suggest" } }), "suggest");
  ok(http.get(`${BASE}/catalog/courses/${data.id}`, { tags: { kind: "api", name: "course" } }), "course");
  ok(send("POST", "/learning/enroll", { courseId: data.id }, session.csrf, { kind: "api", name: "enroll" }), "enroll");
  ok(http.get(`${BASE}/learning`, { tags: { kind: "api", name: "learning" } }), "learning");
  ok(http.get(`${BASE}/engage/lessons/${lesson.id}`, { tags: { kind: "api", name: "lesson" } }), "lesson");
  ok(send("PUT", `/learning/${data.id}/lessons/${lesson.id}`, { completed: true }, session.csrf, { kind: "api", name: "progress" }), "progress");
  if (lesson.videoId) {
    const media = http.get(`${BASE}/media/${lesson.videoId}`, { headers: { range: "bytes=0-15" }, tags: { kind: "media", name: "media" } });
    mediaStart.add(media.status === 206 || media.status === 200);
  }
  if (Math.random() < 0.1) {
    const text = `${data.tag} vu${exec.vu.idInTest} it${exec.vu.iterationInScenario}`;
    const res = send("POST", `/engage/lessons/${lesson.id}/comments`, { text }, session.csrf, { kind: "api", name: "comment" });
    if (ok(res, "comment")) commentsPosted.add(1);
  }
  sleep(1);
}

// NFR-24: every comment acknowledged under load must be stored exactly once.
export function teardown(data) {
  signIn("student@demo.tutorial.com");
  let stored = 0;
  const texts = new Set();
  let duplicates = 0;
  for (const l of data.lessons) {
    for (const c of http.get(`${BASE}/engage/lessons/${l.id}`).json().data.comments) {
      if (!String(c.text).startsWith(data.tag)) continue;
      stored += 1;
      if (texts.has(c.text)) duplicates += 1;
      texts.add(c.text);
    }
  }
  console.log(`CONSISTENCY stored=${stored} duplicates=${duplicates}`);
}
