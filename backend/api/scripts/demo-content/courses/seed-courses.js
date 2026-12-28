import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

/**
 * Publishes the narrated courses and videos made by make_courses.py through the real workflow, over the API (M3; D3 as revised
 * 2026-12-12): the Tutor uploads every file and submits, then the Admin publishes. With SEED_CHECKER_EMAIL set, the Admin first
 * forwards to that Checker, who recommends approval; without it, the Admin publishes directly (recorded as a direct decision).
 * Nothing is written to the database directly, and view and enrolment counters start at zero. Content the Tutor already has
 * with the same title is skipped, so a second run publishes nothing new.
 *
 * Usage, from backend/api (accounts and passwords come from the environment, or from courses/.env.seed, and are never printed):
 *   SEED_API_URL=https://… SEED_TUTOR_EMAIL=… SEED_ADMIN_EMAIL=… SEED_PASSWORD=… node scripts/demo-content/courses/seed-courses.js
 * Separate passwords: SEED_TUTOR_PASSWORD, SEED_ADMIN_PASSWORD, SEED_CHECKER_PASSWORD. Default API: http://localhost:4000/api/v1.
 * Add --dry-run to sign in and list what would be published, without uploading anything.
 * Add --live to use the deployed API. In a terminal, anything that is not set is asked for; passwords are not shown or stored.
 * Add --remove "Title" (repeat it for more) and the Admin removes that published content first, as on the Content page: nothing
 * is deleted, and its Tutor is told and can appeal.
 */
const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, ".env.seed");
// Read KEY=value lines literally: process.loadEnvFile treats " #" as a comment, which cuts passwords that contain "#".
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
}
const env = process.env;
const DRY = process.argv.includes("--dry-run");
const LIVE_API = "https://tutorial-com-api.onrender.com/api/v1";
const API = (process.argv.includes("--live") ? LIVE_API : (env.SEED_API_URL ?? "http://localhost:4000/api/v1")).replace(/\/$/, "");
const REMOVE = process.argv.flatMap((arg, i, all) => (arg === "--remove" && all[i + 1] ? [all[i + 1]] : []));
const MEDIA = env.MEDIA_DIR ?? join(here, "out");
const pass = (role) => env[`SEED_${role}_PASSWORD`] ?? env.SEED_PASSWORD;

/** Asks in the terminal. What is typed for a password is not shown. */
function ask(question, hidden = false) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
    if (hidden) rl._writeToOutput = () => {}; // after the question has been written
  });
}
if (process.stdin.isTTY) {
  for (const [role, label] of [["TUTOR", "Tutor"], ["ADMIN", "Admin"]]) {
    env[`SEED_${role}_EMAIL`] ||= await ask(`${label} email: `);
    if (!pass(role)) env[`SEED_${role}_PASSWORD`] = await ask(`${label} password (not shown): `, true);
  }
}
if (!env.SEED_TUTOR_EMAIL || !env.SEED_ADMIN_EMAIL || !pass("TUTOR") || !pass("ADMIN") || (env.SEED_CHECKER_EMAIL && !pass("CHECKER"))) {
  console.error("Set SEED_TUTOR_EMAIL, SEED_ADMIN_EMAIL and SEED_PASSWORD (or SEED_TUTOR_PASSWORD and SEED_ADMIN_PASSWORD).");
  process.exit(1);
}
const catalog = JSON.parse(readFileSync(join(MEDIA, "catalog.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(MEDIA, "manifest.json"), "utf8"));

/** Free-plan hosting sleeps when idle: wait (up to about three minutes) until the API answers. */
async function wake() {
  for (let i = 0; i < 18; i++) {
    try {
      const res = await fetch(`${API}/health`, { signal: AbortSignal.timeout(10_000) });
      if (res.ok) return;
    } catch { /* still waking */ }
    await new Promise((r) => setTimeout(r, 10_000));
  }
  throw new Error(`The API at ${API} did not answer.`);
}

/** A signed-in API client: keeps the session cookies and sends the CSRF token. */
async function signIn(email, password) {
  const cookies = new Map();
  const keep = (res) => res.headers.getSetCookie().forEach((c) => { const [pair] = c.split(";"); const at = pair.indexOf("="); cookies.set(pair.slice(0, at), pair.slice(at + 1)); });
  const call = async (method, path, { json, body, headers = {} } = {}) => {
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(`${API}${path}`, {
        method,
        headers: { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "), "x-csrf-token": cookies.get("csrf") ?? "", ...(json ? { "content-type": "application/json" } : {}), ...headers },
        body: json ? JSON.stringify(json) : body,
      });
      keep(res);
      const data = await res.json().catch(() => ({}));
      // A busy free-plan server sometimes answers 502/503 for a moment: try again, at most three times.
      if ([502, 503, 504].includes(res.status) && attempt < 3) { await new Promise((r) => setTimeout(r, 5000 * attempt)); continue; }
      if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${data.error?.message ?? ""} ${JSON.stringify(data.error?.details ?? {})}`);
      return data.data;
    }
  };
  await call("POST", "/auth/login", { json: { email, password } });
  const { user } = await call("GET", "/auth/me");
  return { call, user };
}

await wake();
const tutor = await signIn(env.SEED_TUTOR_EMAIL, pass("TUTOR"));
const admin = await signIn(env.SEED_ADMIN_EMAIL, pass("ADMIN"));
const checker = env.SEED_CHECKER_EMAIL ? await signIn(env.SEED_CHECKER_EMAIL, pass("CHECKER")) : null;
const who = (a) => `“${a.user.name}” (roles: ${a.user.roles.join(", ")})`;
if (!tutor.user.roles.includes("tutor")) console.error(`The Tutor slot signed in as ${who(tutor)}; the Admin slot as ${who(admin)}.`);
if (!tutor.user.roles.includes("tutor")) throw new Error("SEED_TUTOR_EMAIL must be a Tutor account.");
if (!admin.user.roles.includes("admin")) throw new Error("SEED_ADMIN_EMAIL must be an Admin account.");
if (checker && !checker.user.roles.includes("checker")) throw new Error("SEED_CHECKER_EMAIL must be a Content Checker account.");
console.log(`Signed in: Tutor “${tutor.user.name}”, Admin “${admin.user.name}”${checker ? `, Checker “${checker.user.name}”` : ""}.`);

const file = (name) => readFileSync(join(MEDIA, name));
const upload = (path, bytes, type, name, extra = {}) => tutor.call("PUT", path, { body: bytes, headers: { "content-type": type, "x-file-name": encodeURIComponent(name), ...extra } });
/** Uploads one lesson's or video's MP4, captions and thumbnail; returns what the content body needs. */
async function uploadMedia(key) {
  const meta = manifest[key];
  if (!meta) throw new Error(`No media for “${key}”: run make_courses.py first.`);
  const video = await upload("/uploads/video", file(`${key}.mp4`), "video/mp4", `${key}.mp4`, { "x-duration-sec": String(meta.durationSec) });
  const captions = await upload("/uploads/subtitle?language=en", file(`${key}.vtt`), "text/vtt", `${key}.en.vtt`);
  const thumbnail = await upload("/uploads/thumbnail", file(`${key}.jpg`), "image/jpeg", `${key}.jpg`);
  return { file: { uploadId: video.uploadId, name: video.name, mimeType: video.mimeType, sizeBytes: video.sizeBytes }, captions: captions.uploadId, thumbnail: thumbnail.uploadId, chapters: meta.chapters };
}

async function publish(body) {
  const sub = await tutor.call("POST", "/content", { json: { ...body, submit: true } });
  if (checker) {
    await admin.call("POST", `/reviews/${sub.id}/assign`, { json: { checkerId: checker.user.id } });
    await checker.call("POST", `/reviews/${sub.id}/recommendation`, { json: { recommendation: "Approve", comments: "Accurate, well structured and clearly narrated. Captions match the audio." } });
  }
  await admin.call("POST", `/reviews/${sub.id}/decision`, { json: { decision: "Publish" } });
  console.log(`Published ${body.type.toLowerCase()} “${body.title}”${body.priceMinor ? ` at $${(body.priceMinor / 100).toFixed(2)}` : ""}.`);
}

if (REMOVE.length) {
  const published = (await admin.call("GET", "/content")).items.filter((c) => c.status === "Published");
  for (const title of REMOVE) {
    const matches = published.filter((c) => c.title.trim().toLowerCase() === title.trim().toLowerCase());
    if (!matches.length) console.log(`Nothing published is called “${title}”.`);
    for (const c of matches) {
      if (!DRY) await admin.call("DELETE", `/content/${c.id}`, { json: { reason: "This was a test upload, so it was taken off the public site." } });
      console.log(`${DRY ? "Would remove" : "Removed"} ${c.type.toLowerCase()} “${c.title}” by ${c.tutorName ?? "its Tutor"}.`);
    }
  }
}

const existing = new Set((await tutor.call("GET", "/content")).items.filter((c) => c.status !== "Removed").map((c) => c.title));
const todo = [...catalog.videos.map((v) => ({ ...v, type: "Video" })), ...catalog.courses.map((c) => ({ ...c, type: "Course" }))];
for (const item of todo) {
  if (existing.has(item.title)) { console.log(`Skipped “${item.title}”: the Tutor already has it.`); continue; }
  if (DRY) { console.log(`Would publish ${item.type.toLowerCase()} “${item.title}”.`); continue; }
  if (item.type === "Video") {
    const m = await uploadMedia(item.key);
    await publish({ type: "Video", title: item.title, description: item.description, categoryId: item.category, file: m.file, thumbnail: { uploadId: m.thumbnail }, subtitles: { mode: "upload", tracks: [{ uploadId: m.captions }] }, chapters: m.chapters });
    continue;
  }
  let cover = null;
  let first = true;
  const sections = [];
  for (const section of item.sections) {
    const lessons = [];
    for (const lesson of section.lessons) {
      const m = await uploadMedia(lesson.key);
      cover ??= m.thumbnail;
      // The first lesson is a free preview, so visitors can try a paid course before buying it.
      lessons.push({ title: lesson.title, isFreePreview: first, file: m.file, subtitles: { tracks: [{ uploadId: m.captions }] }, chapters: m.chapters });
      first = false;
    }
    sections.push({ title: section.title, lessons });
  }
  const coverFile = `${item.key}.jpg`;
  if (existsSync(join(MEDIA, coverFile))) cover = (await upload("/uploads/thumbnail", file(coverFile), "image/jpeg", coverFile)).uploadId;
  await publish({ type: "Course", title: item.title, description: item.description, categoryId: item.category, level: item.level, priceMinor: item.priceMinor, thumbnail: { uploadId: cover }, sections });
}
