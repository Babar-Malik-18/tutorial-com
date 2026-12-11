import { timingSafeEqual } from "node:crypto";
import { User } from "../models/index.js";
import { ApiError, forbidden, unauthorized } from "./errors.js";
import { verifyAccessToken } from "./security.js";

export const ACCESS_COOKIE = "access";
export const REFRESH_COOKIE = "refresh";
export const CSRF_COOKIE = "csrf";
/** The API repeats the CSRF token in this response header: a frontend on another site cannot read the API's cookies. */
export const CSRF_HEADER = "X-CSRF-Token";

/**
 * Attributes shared by every session cookie (NFR-11). Same-site deployments keep SameSite=Lax. Cross-site ones need
 * SameSite=None, which browsers accept only with Secure; Partitioned (CHIPS) keeps them working in browsers that
 * restrict third-party cookies, because they stay tied to the frontend's site.
 */
export function cookieBase(config) {
  if (config.COOKIE_SAMESITE === "none") return { sameSite: "none", secure: true, partitioned: true };
  return { sameSite: "lax", secure: config.NODE_ENV === "production" };
}

/** Removes the session cookies; the attributes must match the ones they were set with. */
export function clearSessionCookies(res, config) {
  const base = cookieBase(config);
  res.clearCookie(ACCESS_COOKIE, base);
  res.clearCookie(REFRESH_COOKIE, { ...base, path: "/api/v1/auth" });
  res.clearCookie(CSRF_COOKIE, base);
  res.removeHeader(CSRF_HEADER);
}

/** Origins allowed to call the API with credentials: the web app's origin plus CORS_ORIGINS. */
export const allowedOrigins = (config) => [...new Set([config.WEB_ORIGIN, ...(config.CORS_ORIGINS ?? [])].map((o) => new URL(o).origin))];

/** True for a shared demo account listed in DEMO_ACCOUNTS. */
export const isDemoAccount = (config, email) => Boolean(email) && (config.DEMO_ACCOUNTS ?? []).includes(String(email).toLowerCase());

/**
 * Keeps a shared demo account usable for everyone: after authenticate, refuses changes that would let one visitor
 * take it over or spoil it for the others (password, email, profile, deletion, signing every device out).
 */
export const refuseDemoAccount = (config) => (req, _res, next) =>
  isDemoAccount(config, req.user?.email)
    ? next(new ApiError(403, "DEMO_ACCOUNT", "This is the shared demo account, so this can't be changed here. Create your own free account to try it."))
    : next();

/**
 * Refuses browser requests sent from pages on other sites. Browsers always send Origin on a cross-site POST, so a
 * forged form or fetch is turned away; clients without an Origin header (not browsers) are unaffected. Used where no
 * CSRF token can be required, such as rotating the refresh token.
 */
export function requireAllowedOrigin(config) {
  const allowed = new Set(allowedOrigins(config));
  return (req, _res, next) => {
    const origin = req.get("origin");
    if (!origin || allowed.has(origin)) return next();
    next(forbidden("The request could not be verified. Reload the page and try again."));
  };
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

/** Reads the access cookie and loads the user fresh, so a removed role takes effect at once (M9-FE-4, NFR-13). */
export function authenticate(config) {
  return async (req, _res, next) => {
    try {
      const token = req.cookies?.[ACCESS_COOKIE];
      if (!token) return next(unauthorized());
      const payload = await verifyAccessToken(config.JWT_SECRET, token).catch(() => null);
      if (!payload) return next(unauthorized("Your session has expired. Sign in again."));
      const user = await User.findById(payload.sub);
      if (!user) return next(unauthorized());
      if ((payload.sv ?? 0) !== (user.sessionVersion ?? 0)) return next(unauthorized("You were signed out. Sign in again."));
      req.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Access is enforced here, on the server. Front-end route guards are only a convenience (M9-FE-4). */
export const requireRole =
  (...roles) =>
  (req, _res, next) => (req.user?.roles.some((r) => roles.includes(r)) ? next() : next(forbidden("This area is not available to your account.")));

/** Double-submit CSRF check for cookie-authenticated state changes. */
export function requireCsrf(req, _res, next) {
  if (safeEqual(req.cookies?.[CSRF_COOKIE], req.get("x-csrf-token"))) return next();
  next(forbidden("The request could not be verified. Reload the page and try again."));
}

export const publicUser = (user) => ({ id: String(user._id), name: user.name, email: user.email, roles: user.roles, tutorId: user.tutorId, emailVerified: user.emailVerified });
