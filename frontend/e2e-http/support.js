import { chromium, expect, request as playwrightRequest } from "@playwright/test";

/** Helpers for real-API browser tests: set up real records through the API, assert in the browser. */
const API = "http://localhost:4000/api/v1/";
const PASSWORD = "Demo#Pass123";
const accounts = { student: "student@demo.tutorial.com", tutor: "tutor@demo.tutorial.com", checker: "checker@demo.tutorial.com", admin: "admin@demo.tutorial.com" };
const rel = (p) => (p.startsWith("/") ? p.slice(1) : p); // a leading slash would drop the /api/v1 prefix

/** A signed-in API client (cookies + CSRF). */
export async function apiAs(role) {
  const ctx = await playwrightRequest.newContext({ baseURL: API });
  const res = await ctx.post("auth/login", { data: { email: accounts[role], password: PASSWORD } });
  expect(res.ok()).toBe(true);
  const csrf = (await ctx.storageState()).cookies.find((c) => c.name === "csrf").value;
  const send = async (method, path, data) => {
    const r = await ctx[method](rel(path), { data: data ?? {}, headers: { "x-csrf-token": csrf } });
    const body = await r.json();
    expect(r.ok(), `${method} ${path}: ${JSON.stringify(body)}`).toBe(true);
    return body.data;
  };
  /** Uploads a file the way the browser does: the raw bytes as the body. */
  const upload = async (kind, data, { type, name, duration = 0, language } = {}) => {
    const path = kind === "video" ? "uploads/video" : `uploads/subtitle?language=${language}`;
    const r = await ctx.put(path, { data, headers: { "x-csrf-token": csrf, "content-type": type, "x-file-name": encodeURIComponent(name), "x-duration-sec": String(duration) } });
    const body = await r.json();
    expect(r.ok(), `upload ${kind}: ${JSON.stringify(body)}`).toBe(true);
    return body.data;
  };
  return { post: (p, d) => send("post", p, d), put: (p, d) => send("put", p, d), get: async (p) => (await ctx.get(rel(p))).json(), upload };
}

let webm;
/** A real, playable WebM made by the browser itself (one second of changing colours), so tests need no video fixture or encoder. */
export function realWebm() {
  webm ??= (async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const base64 = await page.evaluate(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 90;
        const ctx = canvas.getContext("2d");
        const recorder = new MediaRecorder(canvas.captureStream(10), { mimeType: "video/webm" });
        const chunks = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        const stopped = new Promise((resolve) => (recorder.onstop = resolve));
        recorder.start();
        for (let i = 0; i < 12; i += 1) {
          ctx.fillStyle = `hsl(${i * 30}, 70%, 50%)`;
          ctx.fillRect(0, 0, 160, 90);
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        recorder.stop();
        await stopped;
        const bytes = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
        let text = "";
        for (const b of bytes) text += String.fromCharCode(b);
        return btoa(text);
      });
      return Buffer.from(base64, "base64");
    } finally {
      await browser.close();
    }
  })();
  return webm;
}

/** Gives a Video body, or every lesson of a Course body, a real uploaded video owned by `tutor`. */
export async function withFiles(tutor, body) {
  const data = await realWebm();
  const up = (name) => tutor.upload("video", data, { type: "video/webm", name, duration: 1 });
  if (body.type === "Video") return body.file ? body : { ...body, file: await up("lesson.webm") };
  const sections = [];
  for (const s of body.sections ?? []) sections.push({ ...s, lessons: await Promise.all(s.lessons.map(async (l) => (l.file ? l : { ...l, file: await up(`${l.title}.webm`) }))) });
  return { ...body, sections };
}

export const courseBody = (title, over = {}) => ({
  type: "Course",
  title,
  description: "A real course created through the API for an end-to-end test.",
  categoryId: "python",
  level: "Beginner",
  priceMinor: 0,
  sections: [{ title: "Getting started", lessons: [{ title: "Welcome to the course", isFreePreview: true }, { title: "Your first program" }] }],
  ...over,
});

/** Submits as the Tutor, forwards as the Admin, approves as the Checker, publishes as the Admin: the real workflow. Returns the content id. */
export async function publishContent(body) {
  const tutor = await apiAs("tutor");
  const sub = await tutor.post("/content", { ...(await withFiles(tutor, body)), submit: true });
  await approve(sub.id);
  return sub.id;
}

/** Forwards submitted content to the demo Checker, approves it, and publishes it. */
export async function approve(id) {
  const [checker, admin] = await Promise.all([apiAs("checker"), apiAs("admin")]);
  const checkerId = (await admin.get("/reviews/checkers")).data.items.find((c) => c.name === "Demo Content Checker").id;
  await admin.post(`/reviews/${id}/assign`, { checkerId });
  await checker.post(`/reviews/${id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear for learners." });
  await admin.post(`/reviews/${id}/decision`, { decision: "Publish" });
}
