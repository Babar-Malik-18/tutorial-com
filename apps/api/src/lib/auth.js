import { timingSafeEqual } from "node:crypto";
import { User } from "../models/index.js";
import { forbidden, unauthorized } from "./errors.js";
import { verifyAccessToken } from "./security.js";

export const ACCESS_COOKIE = "access";
export const REFRESH_COOKIE = "refresh";
export const CSRF_COOKIE = "csrf";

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
