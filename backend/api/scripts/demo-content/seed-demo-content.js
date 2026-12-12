import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SLIDE_SEC, course, lessons } from "./lessons.js";

/**
 * Publishes the demo lessons made by make-media.mjs through the real workflow, over the API: the Tutor uploads the files and
 * submits, the Admin forwards to the Checker, the Checker recommends approval, and the Admin publishes (D3). Nothing is
 * written to the database directly, and view and enrollment counters start at zero. Content the Tutor already has with the
 * same title is skipped, so running it twice publishes nothing new.
 *
 * Usage, from backend/api, with the API running (the accounts and password come from the environment and are never printed):
 *   SEED_TUTOR_EMAIL=... SEED_CHECKER_EMAIL=... SEED_ADMIN_EMAIL=... SEED_PASSWORD=... node scripts/demo-content/seed-demo-content.js
 * Optional: SEED_API_URL (default http://localhost:4000/api/v1), MEDIA_DIR (default scripts/demo-content/out).
 */
const { SEED_TUTOR_EMAIL, SEED_CHECKER_EMAIL, SEED_ADMIN_EMAIL, SEED_PASSWORD } = process.env;
const API = (process.env.SEED_API_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");
const MEDIA = process.env.MEDIA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "out");
if (!SEED_TUTOR_EMAIL || !SEED_CHECKER_EMAIL || !SEED_ADMIN_EMAIL || !SEED_PASSWORD) {
  console.error("Set SEED_TUTOR_EMAIL, SEED_CHECKER_EMAIL, SEED_ADMIN_EMAIL and SEED_PASSWORD.");
  process.exit(1);
}

/** A signed-in API client: keeps the session cookies and sends the CSRF token. */
async function signIn(email) {
  const cookies = new Map();
  const keep = (res) => res.headers.getSetCookie().forEach((c) => { const [pair] = c.split(";"); const at = pair.indexOf("="); cookies.set(pair.slice(0, at), pair.slice(at + 1)); });
  const call = async (method, path, { json, body, headers = {} } = {}) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "), "x-csrf-token": cookies.get("csrf") ?? "", ...(json ? { "content-type": "application/json" } : {}), ...headers },
      body: json ? JSON.stringify(json) : body,
    });
    keep(res);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${path}: ${data.error?.message ?? res.status} ${JSON.stringify(data.error?.details ?? {})}`);
    return data.data;
  };
  await call("POST", "/auth/login", { json: { email, password: SEED_PASSWORD } });
  const { user } = await call("GET", "/auth/me");
  return { call, user };
}

const tutor = await signIn(SEED_TUTOR_EMAIL);
const checker = await signIn(SEED_CHECKER_EMAIL);
const admin = await signIn(SEED_ADMIN_EMAIL);
if (!tutor.user.roles.includes("tutor") || !checker.user.roles.includes("checker") || !admin.user.roles.includes("admin")) throw new Error("The three accounts must be a Tutor, a Content Checker and an Admin.");

const file = (name) => readFileSync(join(MEDIA, name));
const upload = (path, bytes, type, name, extra = {}) => tutor.call("PUT", path, { body: bytes, headers: { "content-type": type, "x-file-name": encodeURIComponent(name), ...extra } });
/** Uploads one lesson's video, captions and thumbnail; returns their upload ids. */
async function uploadLesson(lesson) {
  const seconds = lesson.slides.length * SLIDE_SEC;
  const video = await upload("/uploads/video", file(`${lesson.key}.mp4`), "video/mp4", `${lesson.key}.mp4`, { "x-duration-sec": String(seconds) });
  const captions = await upload("/uploads/subtitle?language=en", file(`${lesson.key}.vtt`), "text/vtt", `${lesson.key}.en.vtt`);
  const thumbnail = await upload("/uploads/thumbnail", file(`${lesson.key}.jpg`), "image/jpeg", `${lesson.key}.jpg`);
  return { video: { uploadId: video.uploadId, name: video.name, mimeType: video.mimeType, sizeBytes: video.sizeBytes }, captions: captions.uploadId, thumbnail: thumbnail.uploadId };
}
const describe = (lesson) => lesson.slides.flatMap((s) => s.captions).join(" ");

async function publish(body) {
  const sub = await tutor.call("POST", "/content", { json: { ...body, submit: true } });
  await admin.call("POST", `/reviews/${sub.id}/assign`, { json: { checkerId: checker.user.id } });
  await checker.call("POST", `/reviews/${sub.id}/recommendation`, { json: { recommendation: "Approve", comments: "Accurate, clear and suitable for beginners." } });
  await admin.call("POST", `/reviews/${sub.id}/decision`, { json: { decision: "Publish" } });
  console.log(`Published “${body.title}”.`);
}

const existing = new Set((await tutor.call("GET", "/content")).items.filter((c) => c.status !== "Removed").map((c) => c.title));
for (const lesson of lessons) {
  if (existing.has(lesson.title)) {
    console.log(`Skipped “${lesson.title}”: already there.`);
    continue;
  }
  const ids = await uploadLesson(lesson);
  await publish({ type: "Video", title: lesson.title, description: describe(lesson), categoryId: lesson.categoryId, file: ids.video, thumbnail: { uploadId: ids.thumbnail }, subtitles: { mode: "upload", tracks: [{ uploadId: ids.captions }] } });
}

if (existing.has(course.title)) console.log(`Skipped “${course.title}”: already there.`);
else {
  let first = true;
  let cover = null;
  const sections = [];
  for (const section of course.sections) {
    const out = [];
    for (const lesson of section.lessons) {
      const ids = await uploadLesson(lesson);
      cover ??= ids.thumbnail;
      out.push({ title: lesson.title, isFreePreview: first, file: ids.video, subtitles: { tracks: [{ uploadId: ids.captions }] } });
      first = false;
    }
    sections.push({ title: section.title, lessons: out });
  }
  await publish({ type: "Course", title: course.title, description: course.description, categoryId: course.categoryId, level: course.level, priceMinor: 0, thumbnail: { uploadId: cover }, sections });
}
