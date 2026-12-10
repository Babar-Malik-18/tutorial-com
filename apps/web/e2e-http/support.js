import { expect, request as playwrightRequest } from "@playwright/test";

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
  return { post: (p, d) => send("post", p, d), put: (p, d) => send("put", p, d), get: async (p) => (await ctx.get(rel(p))).json() };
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
  const [tutor, checker, admin] = await Promise.all([apiAs("tutor"), apiAs("checker"), apiAs("admin")]);
  const checkers = (await admin.get("/reviews/checkers")).data.items;
  const checkerId = checkers.find((c) => c.name === "Demo Content Checker").id;
  const sub = await tutor.post("/content", { ...body, submit: true });
  await admin.post(`/reviews/${sub.id}/assign`, { checkerId });
  await checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear for learners." });
  await admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" });
  return sub.id;
}
