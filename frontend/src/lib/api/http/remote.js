import { readKey, writeKey } from "@/lib/storage/localStore";
import { POLICY_KEY } from "@/lib/monetization";
import { ApiError } from "../errors";

/**
 * Client-side cache of server data. The UI reads through synchronous, reactive snapshots
 * (useSyncExternalStore), so the http adapter mirrors what the API returns into localStorage under
 * these keys and the same hooks keep working. The server stays the source of truth: every write goes to the API
 * first, then the cache is refreshed from the API's answer. The cache is cleared on sign-out.
 */
const PREFIX = "tutorial-com:http:";
export const cacheKey = (name, id = "") => `${PREFIX}${name}${id ? `:${id}` : ""}`;
export const SESSION_KEY = "tutorial-com:session";

export const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
/**
 * CSRF token for state-changing requests (double submit). When the API shares the page's site, its "csrf" cookie is
 * readable here. When it is on another site (e.g. a separate Render service) it is not, so the token the API repeats in
 * the X-CSRF-Token response header is kept instead. It is cleared with the rest of the cache on sign-out.
 */
const CSRF_KEY = cacheKey("csrf");
export function csrfToken() {
  if (typeof document === "undefined") return "";
  const fromCookie = document.cookie.split("; ").find((c) => c.startsWith("csrf="))?.split("=")[1];
  if (fromCookie) return fromCookie;
  try {
    return window.localStorage.getItem(CSRF_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Keeps the token from a response, if the API sent one. */
export function rememberCsrf(token) {
  if (!token || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CSRF_KEY, token);
  } catch {
    // storage unavailable: same-site deployments still work through the cookie
  }
}

async function send(path, { method = "GET", body }) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["x-csrf-token"] = csrfToken();
  const res = await fetch(`${BASE_URL}${path}`, { method, credentials: "include", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  rememberCsrf(res.headers.get("x-csrf-token"));
  return res;
}

let refreshing = null;
/** One refresh at a time: the rotating refresh token is single-use. */
export const refreshSession = () => (refreshing ??= send("/auth/refresh", { method: "POST" }).finally(() => { refreshing = null; }));

/** JSON request against the API. An expired access token is renewed once, transparently. */
export async function request(path, options = {}) {
  let res;
  try {
    res = await send(path, options);
    if (res.status === 401 && (!path.startsWith("/auth/") || path === "/auth/logout")) {
      const renewed = await refreshSession();
      if (renewed.ok) res = await send(path, options);
    }
  } catch {
    throw new ApiError("NETWORK", "Could not reach the server. Check your connection and try again.");
  }
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.success === false) {
    throw new ApiError(payload.error?.code ?? `HTTP_${res.status}`, payload.error?.message ?? "Request failed.", payload.error?.details);
  }
  return options.withMeta ? { data: payload.data, meta: payload.meta ?? null } : payload.data;
}

/** Writes only when the value changed, so unchanged refreshes cause no re-render. */
function put(key, value) {
  if (JSON.stringify(readKey(key, undefined)) !== JSON.stringify(value)) writeKey(key, value);
}

/** Removes every mirrored key, including the per-user ones, so nothing of the previous user stays in this browser after sign-out. */
export function clearCache() {
  if (typeof window === "undefined") return;
  const stale = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(PREFIX)) stale.push(key);
  }
  stale.forEach((key) => writeKey(key, null));
}

/** Loads everything the signed-in user's screens read synchronously. A dead session signs the user out. */
export async function hydrate(user) {
  if (!user) return;
  try {
    const [me, profile, settings, notifications, activity, content, applications, learning, engage, policy] = await Promise.all([
      request("/auth/me"),
      request("/profile"),
      request("/settings"),
      request("/notifications"),
      request("/activity"),
      request("/content"),
      request("/tutor-applications"),
      request("/learning"),
      request("/engage/state"),
      request("/policy/monetization"),
    ]);
    // Roles and name come from the server, so a role change (for example an approved Tutor) takes effect without signing in again.
    const session = readKey(SESSION_KEY, null);
    const same = (a, b) => a.roles.join() === b.roles.join() && a.tutorId === b.tutorId && a.name === b.name;
    if (session && !same(session.user, me.user)) {
      writeKey(SESSION_KEY, { user: me.user, activeMode: me.user.roles.includes(session.activeMode) ? session.activeMode : "student" });
    }
    put(cacheKey("profile", user.id), profile);
    put(cacheKey("settings", user.id), settings);
    put(cacheKey("notifications", user.id), notifications.items);
    put(cacheKey("activity", user.id), activity.items);
    put(cacheKey("content"), content.items);
    put(cacheKey("applications"), applications.items);
    put(POLICY_KEY, policy); // the Admin's policy, read from the server (same key the screens already read)
    put(cacheKey("learning", user.id), learning);
    put(cacheKey("history", user.id), engage.history);
    put(cacheKey("likes", user.id), engage.likes);
    put(cacheKey("playlists", user.id), engage.playlists);
    if (me.user.roles.includes("admin")) {
      put(cacheKey("checkers"), (await request("/reviews/checkers")).items);
      put(cacheKey("adminusers"), (await request("/admin/users?limit=500")).users);
    }
  } catch (error) {
    if (error.code === "UNAUTHENTICATED") {
      clearCache();
      writeKey(SESSION_KEY, null);
    }
  }
}

export const refresh = {
  profile: async (userId) => put(cacheKey("profile", userId), await request("/profile")),
  notifications: async (userId) => put(cacheKey("notifications", userId), (await request("/notifications")).items),
  activity: async (userId) => put(cacheKey("activity", userId), (await request("/activity")).items),
  applications: async () => put(cacheKey("applications"), (await request("/tutor-applications")).items),
  adminUsers: async () => put(cacheKey("adminusers"), (await request("/admin/users?limit=500")).users),
  content: async () => put(cacheKey("content"), (await request("/content")).items),
  checkers: async () => put(cacheKey("checkers"), (await request("/reviews/checkers")).items),
  learning: async (userId) => put(cacheKey("learning", userId), await request("/learning")),
};
export { put as putCache };
