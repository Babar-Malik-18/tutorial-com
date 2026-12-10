import { Router } from "express";
import { z } from "zod";
import { AuthToken, Session, User } from "../models/index.js";
import { ApiError, badRequest } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { recordActivity } from "../lib/notify.js";
import { hashPassword, randomCode, randomToken, sha256, signAccessToken, verifyPassword } from "../lib/security.js";
import { passwordIssues } from "../lib/password.js";
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, authenticate, publicUser, requireCsrf } from "../lib/auth.js";

const MINUTE = 60_000;
const CODE_TTL = 15 * MINUTE; // verification code
const RESET_TTL = 30 * MINUTE; // reset link
const REFRESH_TTL = 7 * 24 * 60 * MINUTE;
const MAX_CODE_ATTEMPTS = 5;
const MAX_FAILED_LOGINS = 5;
const MAX_CODES_PER_HOUR = 5; // verification emails per account per hour (caps resends and total guess volume)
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
const changePasswordBody = z.object({ currentPassword: z.string().min(1, "Enter your current password."), newPassword: password });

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
  /** A mail failure must never change the response: otherwise it would reveal which emails are registered. */
  const deliver = async (message) => {
    try {
      await mailer.send(message);
    } catch {
      console.error(`Email delivery failed (${message.kind}).`); // no address, code or token in the log
    }
  };
  const cookie = (maxAge, extra = {}) => ({ httpOnly: true, sameSite: "lax", secure, maxAge, ...extra });

  async function startSession(res, user) {
    const refresh = randomToken();
    await Session.create({ userId: user._id, refreshHash: sha256(refresh), expiresAt: new Date(Date.now() + REFRESH_TTL), sessionVersion: user.sessionVersion ?? 0 });
    res.cookie(ACCESS_COOKIE, await signAccessToken(config.JWT_SECRET, user), cookie(15 * MINUTE));
    res.cookie(REFRESH_COOKIE, refresh, cookie(REFRESH_TTL, { path: "/api/v1/auth" }));
    res.cookie(CSRF_COOKIE, randomToken(16), { httpOnly: false, sameSite: "lax", secure, maxAge: REFRESH_TTL });
  }
  /** Ends every session of a user at once: raises sessionVersion atomically (access tokens stop working) and ends refresh sessions. */
  async function endAllSessions(userId) {
    const user = await User.findOneAndUpdate({ _id: userId }, { $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
    await Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
    return user;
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
      await deliver({ to: user.email, kind: "verify", code });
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
      // Count the attempt atomically before comparing, so parallel guesses cannot exceed the limit.
      const counted = await AuthToken.findOneAndUpdate(
        { _id: latest._id, usedAt: null, attempts: { $lt: MAX_CODE_ATTEMPTS } },
        { $inc: { attempts: 1 } },
        { returnDocument: "after" },
      );
      if (!counted) throw new ApiError(400, "TOKEN_INVALID", "Too many incorrect attempts. Request a new code.");
      if (counted.hash !== sha256(`verify:${address}:${code}`)) {
        const spent = counted.attempts >= MAX_CODE_ATTEMPTS;
        if (spent) await AuthToken.updateOne({ _id: counted._id, usedAt: null }, { usedAt: new Date() });
        throw new ApiError(400, "TOKEN_INVALID", spent ? "Too many incorrect attempts. Request a new code." : "That code is incorrect.");
      }
      // Consume the code conditionally: only one concurrent request can win.
      const consumed = await AuthToken.findOneAndUpdate({ _id: counted._id, usedAt: null }, { usedAt: new Date() });
      if (!consumed) throw new ApiError(400, "TOKEN_INVALID", "This code or link is invalid or has already been used.");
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
      const recent = user ? await AuthToken.countDocuments({ type: "verify", userId: user._id, createdAt: { $gt: new Date(Date.now() - 60 * MINUTE) } }) : 0;
      if (user && !user.emailVerified && recent < MAX_CODES_PER_HOUR) {
        const code = randomCode();
        await issueToken("verify", user, `${user.email}:${code}`, CODE_TTL);
        await deliver({ to: user.email, kind: "verify", code });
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
        // Atomic increment so concurrent guesses are all counted; the lock is a conditional update.
        const updated = await User.findOneAndUpdate({ _id: user._id }, { $inc: { failedLogins: 1 } }, { returnDocument: "after" });
        if (updated && updated.failedLogins >= MAX_FAILED_LOGINS) {
          await User.updateOne({ _id: user._id, failedLogins: { $gte: MAX_FAILED_LOGINS } }, { lockedUntil: new Date(Date.now() + LOCK_MS), failedLogins: 0 });
        }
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
      const hash = presented ? sha256(presented) : null;
      const now = new Date();
      // Atomic rotation: only one request can revoke a live session; any other presenter of the same token is reuse.
      const session = hash && (await Session.findOneAndUpdate({ refreshHash: hash, revokedAt: null, expiresAt: { $gt: now } }, { revokedAt: now, revokedReason: "rotated" }));
      if (!session) {
        const known = hash && (await Session.findOne({ refreshHash: hash }));
        // A rotated token shown again means it was copied: end every session of that user. A token that was ended on purpose
        // (sign-out, sign out everywhere, password change) just gets a 401, so a signed-out device cannot sign the owner out.
        if (known?.revokedReason === "rotated") await Session.updateMany({ userId: known.userId, revokedAt: null }, { revokedAt: now, revokedReason: "reuse" });
        if (known) clearSession(res);
        throw new ApiError(401, "UNAUTHENTICATED", known ? "Your session has ended. Sign in again." : "Sign in to continue.");
      }
      const user = await User.findById(session.userId);
      if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
      if ((session.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {
        clearSession(res); // begun before a sign-out-everywhere or password change
        throw new ApiError(401, "UNAUTHENTICATED", "Your session has ended. Sign in again.");
      }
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
      if (presented) await Session.updateOne({ refreshHash: sha256(presented), userId: req.user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
      clearSession(res);
      ok(res);
    }),
  );

  /** Signs out every other device at once (a lost phone, a shared computer). This device gets a fresh session. */
  router.post(
    "/logout-all",
    authenticate(config),
    requireCsrf,
    handler(async (req, res) => {
      const user = await endAllSessions(req.user._id);
      await startSession(res, user);
      await recordActivity(user._id, "Signed out of all other devices");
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
        await deliver({ to: user.email, kind: "reset", token });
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
      await endAllSessions(user._id); // sign out everywhere, including access tokens already issued
      ok(res);
    }),
  );

  /** Change the password while signed in (M2-FE-4). Needs the current password; every other session is signed out and this one gets fresh tokens. */
  router.post(
    "/change-password",
    authenticate(config),
    requireCsrf,
    handler(async (req, res) => {
      const body = parse(changePasswordBody, req.body);
      const user = req.user;
      if (user.lockedUntil && user.lockedUntil > new Date()) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many failed attempts. Try again in 15 minutes.");
      if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
        // Counted like a failed sign-in: a stolen session must not be able to guess the current password.
        const updated = await User.findOneAndUpdate({ _id: user._id }, { $inc: { failedLogins: 1 } }, { returnDocument: "after" });
        if (updated && updated.failedLogins >= MAX_FAILED_LOGINS) await User.updateOne({ _id: user._id, failedLogins: { $gte: MAX_FAILED_LOGINS } }, { lockedUntil: new Date(Date.now() + LOCK_MS), failedLogins: 0 });
        throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", { currentPassword: "That is not your current password." });
      }
      if (await verifyPassword(body.newPassword, user.passwordHash)) throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", { newPassword: "Choose a password you have not used before here." });
      user.passwordHash = await hashPassword(body.newPassword);
      user.failedLogins = 0;
      user.lockedUntil = null;
      await user.save();
      await startSession(res, await endAllSessions(user._id)); // other devices end at once; this one continues
      await recordActivity(user._id, "Changed password");
      ok(res);
    }),
  );

  return router;
}
