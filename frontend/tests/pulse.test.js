// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The quick "has anything changed?" check: it loads only what changed (M9-FE-3). */
const answer = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
const ok = (data) => answer(200, { success: true, data });
const admin = { id: "u1", name: "Ann", roles: ["admin"] };
let marks;
let paths;
let pulse;

beforeEach(async () => {
  vi.resetModules();
  window.localStorage.clear();
  marks = { latest: "n1", unread: 1, catalog: "a", work: "w" };
  paths = [];
  vi.stubGlobal("fetch", (url) => {
    const path = String(url).replace(/^.*\/api\/v1/, "").split("?")[0];
    paths.push(path);
    if (path === "/notifications/pulse") return marks ? ok(marks) : answer(401, { success: false, error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
    if (path === "/auth/me") return marks ? ok({ user: admin }) : answer(401, { success: false, error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
    if (path === "/auth/refresh") return answer(401, { success: false, error: { code: "UNAUTHENTICATED", message: "no" } });
    return ok({ items: [], users: [], history: [], likes: [], playlists: [] });
  });
  ({ pulse } = await import("@/lib/api/http/pulse"));
});
afterEach(() => vi.unstubAllGlobals());

const after = async (change) => {
  paths = [];
  marks = change && { ...marks, ...change };
  await pulse(admin);
  return paths.filter((p) => p !== "/notifications/pulse");
};

describe("quick update check", () => {
  it("asks one small question while nothing changes", async () => {
    await pulse(admin);
    expect(paths).toEqual(["/notifications/pulse"]);
    expect(await after({})).toEqual([]);
  });

  it("loads the content lists after a review step, and the public catalog after a publication", async () => {
    await pulse(admin);
    expect(await after({ work: "w2" })).toEqual(expect.arrayContaining(["/content", "/reviews/checkers"]));
    expect(await after({ catalog: "b" })).toEqual(["/catalog/courses", "/catalog/videos"]);
    expect(await after({ unread: 0 })).toEqual(["/notifications"]);
  });

  it("brings everything up to date when a notification arrives", async () => {
    await pulse(admin);
    expect(await after({ latest: "n2", unread: 2 })).toEqual(expect.arrayContaining(["/notifications", "/content", "/tutor-applications", "/reviews/checkers", "/admin/users"]));
  });

  it("signs the user out when the session has ended", async () => {
    await pulse(admin);
    window.localStorage.setItem("tutorial-com:session", JSON.stringify({ user: admin, activeMode: "admin" }));
    await after(null);
    expect(window.localStorage.getItem("tutorial-com:session")).toBeNull();
  });
});
