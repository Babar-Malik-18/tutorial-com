import { Router } from "express";
import { z } from "zod";
import { AuthToken, Session, User } from "../models/index.js";
import { ApiError, badRequest } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { hashPassword, randomCode, randomToken, sha256, signAccessToken, verifyPassword } from "../lib/security.js";
import { passwordIssues } from "../lib/password.js";
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, authenticate, publicUser, requireCsrf } from "../lib/auth.js";

const MINUTE = 60_000;
const CODE_TTL = 15 * MINUTE; // verification code
const RESET_TTL = 30 * MINUTE; // reset link
const REFRESH_TTL = 7 * 24 * 60 * MINUTE;
const MAX_CODE_ATTEMPTS = 5;
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * MINUTE;

const email = z.string().trim().toLowerCase().email("Enter a valid email address.");
const password = z.string().superRefine((value, ctx) => {
  const issues = passwordIssues(value);
  if (issues.length) ctx.addIssue({ code: "custom", message: `Password needs ${issues.join(", ")}.` });
});

const registerBody = z.object({ name: z.string().trim().min(2, "Enter your full name.").max(100), email, password });
const loginBody = z.object({ email, password: z.string().min(1) });
const verifyBody = z.object({ email, code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") });
const emailBody = z.object({ email });
const tokenBody = z.object({ token: z.string().min(10) });
const resetBody = z.object({ token: z.string().min(10), password });

function tokenProblem(token, now = new Date()) {
  if (!token || token.usedAt) return new ApiError(400, "TOKEN_INVALID", "This code or link is invalid or has already been used.");
  if (token.expiresAt <= now) return new ApiError(400, "TOKEN_EXPIRED", "This code or link has expired. Request a new one.");
  return null;
}

async function issueToken(type, user, secret, ttl) {
  await AuthToken.updateMany({ type, userId: user._id, usedAt: null }, { usedAt: new Date() }); // a new code replaces older ones
  await AuthToken.create({ type, userId: user._id, hash: sha256(`${type}:${secret}`), expiresAt: new Date(Date.now() + ttl) });
}

/** Auth endpoints (M1-FE-1/2/3/5/6). Email is only written to the dev mailer: no real email is sent. */
export function authRouter({ config, mailer }) {
  const router = Router();
  const secure = config.NODE_ENV === "production";
  const cookie = (maxAge, extra = {}) => ({ httpOnly: true, sameSite: "lax", secure, maxAge, ...extra });

  async function startSession(res, user) {
    const refresh = randomToken();
    await Session.create({ userId: user._id, refreshHash: sha256(refresh), expiresAt: new Date(Date.now() + REFRESH_TTL) });
    res.cookie(ACCESS_COOKIE, await signAccessToken(config.JWT_SECRET, user), cookie(15 * MINUTE));
    res.cookie(REFRESH_COOKIE, refresh, cookie(REFRESH_TTL, { path: "/api/v1/auth" }));
    res.cookie(CSRF_COOKIE, randomToken(16), { httpOnly: false, sameSite: "lax", secure, maxAge: REFRESH_TTL });
  }
  const clearSession = (res) => {
    res.clearCookie(ACCESS_COOKIE);
    res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
    res.clearCookie(CSRF_COOKIE);
  };

  router.post(
    "/register",
    handler(async (req, res) => {
      const body = parse(registerBody, req.body);
      if (await User.exists({ email: body.email })) throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.");
      const user = await User.create({ name: body.name, email: body.email, passwordHash: await hashPassword(body.password) });
      const code = randomCode();
      await issueToken("verify", user, `${user.email}:${code}`, CODE_TTL);
      await mailer.send({ to: user.email, kind: "verify", code });
      ok(res, { email: user.email }, 201);
    }),
  );

  router.post(
    "/verify-email",
    handler(async (req, res) => {
      const { email: address, code } = parse(verifyBody, req.body);
      const user = await User.findOne({ email: address });
      const latest = user && (await AuthToken.findOne({ type: "verify", userId: user._id, usedAt: null }).sort({ createdAt: -1 }));
      const problem = tokenProblem(latest);
      if (problem) throw problem;
      if (latest.hash !== sha256(`verify:${address}:${code}`)) {
        latest.attempts += 1;
        if (latest.attempts >= MAX_CODE_ATTEMPTS) latest.usedAt = new Date(); // too many wrong tries invalidates the code
        await latest.save();
        throw new ApiError(400, "TOKEN_INVALID", latest.usedAt ? "Too many incorrect attempts. Request a new code." : "That code is incorrect.");
      }
      latest.usedAt = new Date();
      await latest.save();
      user.emailVerified = true;
      await user.save();
      ok(res, { user: publicUser(user) });
    }),
  );

  router.post(
    "/verify-email/resend",
    handler(async (req, res) => {
      const { email: address } = parse(emailBody, req.body);
      const user = await User.findOne({ email: address });
      if (user && !user.emailVerified) {
        const code = randomCode();
        await issueToken("verify", user, `${user.email}:${code}`, CODE_TTL);
        await mailer.send({ to: user.email, kind: "verify", code });
      }
      ok(res); // identical answer whether or not the account exists
    }),
  );

  router.post(
    "/login",
    handler(async (req, res) => {
      const body = parse(loginBody, req.body);
      const user = await User.findOne({ email: body.email });
      const generic = new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
      if (!user) throw generic;
      if (user.lockedUntil && user.lockedUntil > new Date()) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many failed sign-in attempts. Try again in 15 minutes.");
      if (!(await verifyPassword(body.password, user.passwordHash))) {
        user.failedLogins += 1;
        if (user.failedLogins >= MAX_FAILED_LOGINS) {
          user.lockedUntil = new Date(Date.now() + LOCK_MS);
          user.failedLogins = 0;
        }
        await user.save();
        throw generic;
      }
      if (!user.emailVerified) throw new ApiError(403, "EMAIL_NOT_VERIFIED", "Verify your email address before signing in.", { email: user.email });
      user.failedLogins = 0;
      user.lockedUntil = null;
      await user.save();
      await startSession(res, user);
      ok(res, { user: publicUser(user) });
    }),
  );

  /** Rotates the refresh token. Presenting an already-used token revokes every session of that user. */
  router.post(
    "/refresh",
    handler(async (req, res) => {
      const presented = req.cookies?.[REFRESH_COOKIE];
      const session = presented && (await Session.findOne({ refreshHash: sha256(presented) }));
      if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
      if (session.revokedAt || session.expiresAt <= new Date()) {
        if (session.revokedAt) await Session.updateMany({ userId: session.userId, revokedAt: null }, { revokedAt: new Date() });
        clearSession(res);
        throw new ApiError(401, "UNAUTHENTICATED", "Your session has ended. Sign in again.");
      }
      const user = await User.findById(session.userId);
      if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
      session.revokedAt = new Date();
      await session.save();
      await startSession(res, user);
      ok(res, { user: publicUser(user) });
    }),
  );

  router.post(
    "/logout",
    authenticate(config),
    requireCsrf,
    handler(async (req, res) => {
      const presented = req.cookies?.[REFRESH_COOKIE];
      if (presented) await Session.updateOne({ refreshHash: sha256(presented), userId: req.user._id }, { revokedAt: new Date() });
      clearSession(res);
      ok(res);
    }),
  );

  router.get("/me", authenticate(config), (req, res) => ok(res, { user: publicUser(req.user) }));

  router.post(
    "/forgot-password",
    handler(async (req, res) => {
      const { email: address } = parse(emailBody, req.body);
      const user = await User.findOne({ email: address });
      if (user) {
        const token = randomToken();
        await issueToken("reset", user, token, RESET_TTL);
        await mailer.send({ to: user.email, kind: "reset", token });
      }
      ok(res); // never reveals whether the email is registered
    }),
  );

  router.post(
    "/reset-password/check",
    handler(async (req, res) => {
      const { token } = parse(tokenBody, req.body);
      const found = await AuthToken.findOne({ type: "reset", hash: sha256(`reset:${token}`) });
      const problem = tokenProblem(found);
      if (problem) throw problem;
      ok(res, { valid: true });
    }),
  );

  router.post(
    "/reset-password",
    handler(async (req, res) => {
      const { token, password: next } = parse(resetBody, req.body);
      const found = await AuthToken.findOne({ type: "reset", hash: sha256(`reset:${token}`) });
      const problem = tokenProblem(found);
      if (problem) throw problem;
      const user = await User.findById(found.userId);
      if (!user) throw badRequest("TOKEN_INVALID", "This code or link is invalid or has already been used.");
      user.passwordHash = await hashPassword(next);
      user.failedLogins = 0;
      user.lockedUntil = null;
      await user.save();
      found.usedAt = new Date();
      await found.save();
      await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() }); // sign out everywhere
      ok(res);
    }),
  );

  return router;
}
