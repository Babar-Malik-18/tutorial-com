import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { httpApi } from "@/lib/api/http";
import { cacheKey } from "@/lib/api/http/remote";

/** The http adapter against a fake fetch: request shape (credentials, CSRF), renewal of an expired session, and the cache. */
const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const ok = (data) => json(200, { success: true, data });
let calls;

function route(handlers) {
  calls = [];
  vi.stubGlobal("fetch", (url, init = {}) => {
    const path = String(url).replace(/^.*\/api\/v1/, "");
    calls.push({ path, method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body ? JSON.parse(init.body) : undefined, credentials: init.credentials });
    const handler = handlers[`${init.method ?? "GET"} ${path}`];
    return handler ? handler(calls.length) : json(404, { success: false, error: { code: "NOT_FOUND", message: "no" } });
  });
}
beforeEach(() => {
  document.cookie = "csrf=tok123";
});
afterEach(() => vi.unstubAllGlobals());

describe("staying signed in and riding out a sleeping server (NFR-03, NFR-11)", () => {
  const unauth = () => json(401, { success: false, error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
  let remote;
  beforeEach(async () => {
    remote = await import("@/lib/api/http/remote");
    remote.retryPolicy.delays = [0, 0, 0];
  });

  it("renews an expired session when /auth/me answers 401, instead of signing the user out", async () => {
    let first = true;
    route({
      "GET /auth/me": () => (first ? ((first = false), unauth()) : ok({ user: { id: "u1" } })),
      "POST /auth/refresh": () => ok({ user: { id: "u1" } }),
    });
    expect(await remote.request("/auth/me")).toEqual({ user: { id: "u1" } });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /auth/me", "POST /auth/refresh", "GET /auth/me"]);
  });

  it("does not try to renew a session after a failed sign-in or a failed renewal", async () => {
    route({ "POST /auth/login": () => json(401, { success: false, error: { code: "INVALID_CREDENTIALS", message: "no" } }), "POST /auth/refresh": unauth });
    await expect(remote.request("/auth/login", { method: "POST", body: {} })).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(remote.request("/auth/refresh", { method: "POST" })).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(calls.map((c) => c.path)).toEqual(["/auth/login", "/auth/refresh"]);
  });

  it("retries a save while the server wakes up (502, then no answer, then saved)", async () => {
    let n = 0;
    vi.stubGlobal("fetch", (url, init = {}) => {
      n += 1;
      if (n === 1) return json(502, { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "waking" } });
      if (n === 2) return Promise.reject(new TypeError("Failed to fetch"));
      return ok({ saved: init.method });
    });
    expect(await remote.request("/settings/preferences", { method: "PUT", body: { language: "ur" } })).toEqual({ saved: "PUT" });
    expect(n).toBe(3);
  });

  it("takes an AI limitation as the answer instead of waiting for a server that is awake", async () => {
    let n = 0;
    vi.stubGlobal("fetch", () => ((n += 1), json(502, { success: false, error: { code: "AI_LIMITATION", message: "busy" } })));
    await expect(remote.request("/captions/c1?language=bn")).rejects.toMatchObject({ code: "AI_LIMITATION", message: "busy" });
    expect(n).toBe(1);
  });

  it("never repeats a POST on its own, and explains a sleeping server plainly", async () => {
    let n = 0;
    vi.stubGlobal("fetch", () => ((n += 1), Promise.reject(new TypeError("Failed to fetch"))));
    await expect(remote.request("/content", { method: "POST", body: {} })).rejects.toMatchObject({ code: "NETWORK", message: expect.stringMatching(/starting up/i) });
    expect(n).toBe(1);
  });
});

describe("http adapter (M1, M2, M3 wiring)", () => {
  it("sends cookies, JSON and the CSRF header on changes and returns the API's error code", async () => {
    route({ "POST /auth/login": () => json(401, { success: false, error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." } }) });
    await expect(httpApi.auth.login({ email: "a@b.co", password: "x" })).rejects.toMatchObject({ code: "INVALID_CREDENTIALS", message: "Invalid email or password." });
    expect(calls[0]).toMatchObject({ method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "x-csrf-token": "tok123" } });
  });

  it("uses the CSRF token from the API's response header when the API is on another site (M11)", async () => {
    document.cookie = "csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT"; // another site's cookie is not readable here
    route({
      "POST /auth/login": () => Promise.resolve(new Response(JSON.stringify({ success: true, data: { user: { id: "u1", name: "Ann", email: "a@b.co", roles: ["student"] } } }), { status: 200, headers: { "Content-Type": "application/json", "X-CSRF-Token": "remote456" } })),
      "POST /auth/logout": () => ok({}),
    });
    await httpApi.auth.login({ email: "a@b.co", password: "Secret#123" }).catch(() => {});
    expect(window.localStorage.getItem(cacheKey("csrf"))).toBe("remote456");
    await httpApi.auth.logout("u1").catch(() => {});
    const logout = calls.find((c) => c.path === "/auth/logout");
    expect(logout.headers["x-csrf-token"]).toBe("remote456");
    expect(window.localStorage.getItem(cacheKey("csrf"))).toBeNull(); // forgotten on sign-out
  });

  it("renews an expired session once and retries the request", async () => {
    let first = true;
    route({
      "PUT /profile": () => (first ? ((first = false), json(401, { success: false, error: { code: "UNAUTHENTICATED", message: "x" } })) : ok({ name: "Ann", headline: "new", bio: "", picture: null })),
      "POST /auth/refresh": () => ok({ user: {} }),
      "GET /activity": () => ok({ items: [] }),
    });
    await httpApi.profiles.update("u1", { name: "Ann", headline: "new", bio: "" });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["PUT /profile", "POST /auth/refresh", "PUT /profile", "GET /activity"]);
    expect(httpApi.profiles.get("u1").headline).toBe("new");
  });

  it("saving content posts, refreshes the cached list and reports the saved record", async () => {
    const saved = { id: "c1", title: "Closures", status: "Draft" };
    route({ "POST /content": () => json(201, { success: true, data: saved }), "GET /content": () => ok({ items: [saved] }) });
    expect(await httpApi.review.saveSubmission("t", { type: "Video", title: "Closures" })).toEqual(saved);
    expect(calls[0].body).toMatchObject({ type: "Video", title: "Closures", submit: false });
    expect(httpApi.review.listSubmissions()).toEqual([saved]);
    expect(httpApi.review.getSubmission("c1")).toEqual(saved);
  });

  it("surfaces validation details so forms can mark the fields", async () => {
    route({ "POST /content": () => json(400, { success: false, error: { code: "VALIDATION_ERROR", message: "Fix", details: { title: "Enter a title of at least 5 characters." } } }) });
    await expect(httpApi.review.saveSubmission("t", { type: "Video", title: "x" }, { submit: true })).rejects.toMatchObject({ details: { title: "Enter a title of at least 5 characters." } });
  });

  it("hides a private profile from others in the owner's preview, and reports a network failure plainly", async () => {
    route({ "PUT /settings/privacy": () => ok({ preferences: { language: "en", categories: [] }, privacy: { profileVisible: false, showLearning: false }, notifications: { content: true, account: true, course: true } }), "GET /activity": () => ok({ items: [] }) });
    await httpApi.settings.save("u1", "privacy", { profileVisible: false, showLearning: false });
    expect(() => httpApi.profiles.getPublic("someone-else", "u1")).toThrow(/private/);
    expect(window.localStorage.getItem(cacheKey("settings", "u1"))).toContain("profileVisible");
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    await expect(httpApi.auth.requestPasswordReset("a@b.co")).rejects.toMatchObject({ code: "NETWORK" });
    // An answer cut off on the way is a failure too, never an empty success (found in WebKit, 2026-12-28).
    vi.stubGlobal("fetch", async () => new Response('{"success":true,"data":{"elig', { status: 200 }));
    await expect(httpApi.courseReviews.mine({ id: "u1" }, "c1")).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("sign-out removes every mirrored key, including the per-user ones", async () => {
    window.localStorage.setItem(cacheKey("profile", "u1"), "{}");
    window.localStorage.setItem(cacheKey("notifications", "u1"), "[]");
    window.localStorage.setItem(cacheKey("content"), "[]");
    window.localStorage.setItem("tutorial-com:other", "keep");
    route({ "POST /auth/logout": () => ok(null) });
    await httpApi.auth.logout();
    expect(Object.keys(window.localStorage).filter((k) => k.startsWith("tutorial-com:http:"))).toEqual([]);
    expect(window.localStorage.getItem("tutorial-com:other")).toBe("keep");
  });

  it("falls back to the mock adapter for modules the API does not have yet", () => {
    expect(typeof httpApi.learning.enroll).toBe("function"); // learning (M5) is still the browser-local mock
    expect(httpApi.catalog.isAsync).toBe(true); // the catalog is not: it reads the API and never the fixtures
    expect(httpApi.catalog.listCourseIds()).toEqual([]);
  });
});
