import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { AccountAppeal, AuthToken, Session, User } from "../models/index.js";
import { removalOf, removedError } from "../lib/accounts.js";
import { ApiError, badRequest } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { hashPassword, randomCode, randomToken, sha256, signAccessToken, verifyPassword } from "../lib/security.js";
import { confirmPassword } from "../lib/lockout.js";
import { takeQuota } from "../lib/quota.js";
import { passwordIssues } from "../lib/password.js";
import { adminIdList, isManagedStaff, refuseManagedStaff } from "../lib/staff.js";
import { ACCESS_COOKIE, CSRF_COOKIE, CSRF_HEADER, REFRESH_COOKIE, authenticate, clearSessionCookies, cookieBase, publicUser, requireAllowedOrigin, requireCsrf, suspendedError } from "../lib/auth.js";

/** Content Checkers ask the Admin to change their password or email (owner's decision, 2026-12-13). */
const ownCredentials = (what) => (req, _res, next) => {
  try {
    refuseManagedStaff(req.user, what);
    next();
  } catch (error) {
    next(error);
  }
};

const MINUTE = 60_000;
const CODE_TTL = 15 * MINUTE; // verification code
const RESET_TTL = 30 * MINUTE; // reset link
const REVERT_TTL = 7 * 24 * 60 * MINUTE; // "this wasn't me" link sent to the old address after an email change
const REFRESH_TTL = 7 * 24 * 60 * MINUTE;
/** How long a just-rotated refresh token may be presented again without counting as theft (NFR-11; usual practice, e.g. Okta's grace period). */
const REFRESH_GRACE = 60 * 1000;
const MAX_GRACE_RENEWALS = 3; // a few tabs renewing at once; more is treated as a copied token
/** The sign-in a session belongs to (sessions from before families existed are their own family). */
const familyOf = (s) => s.familyId ?? s._id;
// Holds an $or: combine it with another $or through $and, never by spreading both into one object (the second would win).
const inFamily = (family) => ({ $or: [{ familyId: family }, { _id: family }] });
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
const changePasswordBody = z.object({ currentPassword: z.string().min(1, "Enter your current password."), newPassword: password, code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your email.") });
const passwordCodeBody = z.object({ currentPassword: z.string().min(1, "Enter your current password.") });
const changeEmailBody = z.object({ newEmail: email, password: z.string().min(1, "Enter your password.").max(200) });
const accountAppealBody = z.object({ token: z.string().min(1).max(200), message: z.string().trim().min(20, "Explain why the account should come back (at least 20 characters).").max(2000, "Keep the appeal under 2000 characters.") });
const codeBody = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") });

function tokenProblem(token, now = new Date()) {
  if (!token || token.usedAt) return new ApiError(400, "TOKEN_INVALID", "This code or link is invalid or has already been used.");
  if (token.expiresAt <= now) return new ApiError(400, "TOKEN_EXPIRED", "This code or link has expired. Request a new one.");
  return null;
}

/**
 * After an email change, the previous address stays reserved for its owner while its undo link is valid, so nobody can
 * register it or move another account onto it to block the owner's recovery.
 */
async function emailReserved(address, exceptUserId = null) {
  const filter = { type: "revert", newEmail: address, usedAt: null, expiresAt: { $gt: new Date() } };
  if (exceptUserId) filter.userId = { $ne: exceptUserId };
  return Boolean(await AuthToken.exists(filter));
}

async function issueToken(type, user, secret, ttl, extra = {}) {
  await AuthToken.updateMany({ type, userId: user._id, usedAt: null }, { usedAt: new Date() }); // a new code replaces older ones
  await AuthToken.create({ type, userId: user._id, hash: sha256(`${type}:${secret}`), expiresAt: new Date(Date.now() + ttl), ...extra });
}

/**
 * Checks a 6-digit code against the latest token and consumes it. Attempts are counted atomically before comparing, so
 * parallel guesses cannot exceed the limit, and only one request can consume the code.
 */
async function consumeCode(latest, expectedHash) {
  const problem = tokenProblem(latest);
  if (problem) throw problem;
  const counted = await AuthToken.findOneAndUpdate({ _id: latest._id, usedAt: null, attempts: { $lt: MAX_CODE_ATTEMPTS } }, { $inc: { attempts: 1 } }, { returnDocument: "after" });
  if (!counted) throw new ApiError(400, "TOKEN_INVALID", "Too many incorrect attempts. Request a new code.");
  if (counted.hash !== expectedHash) {
    const spent = counted.attempts >= MAX_CODE_ATTEMPTS;
    if (spent) await AuthToken.updateOne({ _id: counted._id, usedAt: null }, { usedAt: new Date() });
    throw new ApiError(400, "TOKEN_INVALID", spent ? "Too many incorrect attempts. Request a new code." : "That code is incorrect.");
  }
  const consumed = await AuthToken.findOneAndUpdate({ _id: counted._id, usedAt: null }, { usedAt: new Date() });
  if (!consumed) throw new ApiError(400, "TOKEN_INVALID", "This code or link is invalid or has already been used.");
}

/** Auth endpoints (M1-FE-1/2/3/5/6). Email is only written to the dev mailer: no real email is sent. */
export function authRouter({ config, mailer, google = { enabled: false } }) {
  const router = Router();
  const base = cookieBase(config);
  /** A mail failure must never change the response: otherwise it would reveal which emails are registered. */
  const deliver = async (message) => {
    try {
      await mailer.send(message);
    } catch {
      console.error(`Email delivery failed (${message.kind}).`); // no address, code or token in the log
    }
  };
  const cookie = (maxAge, extra = {}) => ({ httpOnly: true, ...base, maxAge, ...extra });

  async function startSession(res, user, familyId = null) {
    const refresh = randomToken();
    const session = new Session({ userId: user._id, refreshHash: sha256(refresh), expiresAt: new Date(Date.now() + REFRESH_TTL), sessionVersion: user.sessionVersion ?? 0 });
    session.familyId = familyId ?? session._id;
    await session.save();
    // A renewal racing a sign-out: if the sign-out marked the family before this row existed, end this row now.
    // (If it ran after, its update already covered this row.)
    if (familyId && (await Session.exists({ ...inFamily(familyId), familyEndedAt: { $ne: null } }))) {
      await Session.updateOne({ _id: session._id }, { revokedAt: new Date(), revokedReason: "ended", familyEndedAt: new Date() });
      clearSession(res);
      throw new ApiError(401, "UNAUTHENTICATED", "Your session has ended. Sign in again.");
    }
    res.cookie(ACCESS_COOKIE, await signAccessToken(config.JWT_SECRET, user), cookie(15 * MINUTE));
    res.cookie(REFRESH_COOKIE, refresh, cookie(REFRESH_TTL, { path: "/api/v1/auth" }));
    const csrf = randomToken(16);
    res.cookie(CSRF_COOKIE, csrf, { httpOnly: false, ...base, maxAge: REFRESH_TTL });
    res.set(CSRF_HEADER, csrf);
  }
  /** Ends every session of a user at once: raises sessionVersion atomically (access tokens stop working) and ends refresh sessions. */
  async function endAllSessions(userId) {
    const user = await User.findOneAndUpdate({ _id: userId }, { $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
    await Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
    return user;
  }
  const clearSession = (res) => clearSessionCookies(res, config);
  const removed = async (user) => {
    const token = randomToken();
    await issueToken("appeal", user, token, 60 * MINUTE);
    return removedError(user, token);
  };

  router.post(
    "/register",
    handler(async (req, res) => {
      const body = parse(registerBody, req.body);
      if ((await User.exists({ email: body.email })) || (await emailReserved(body.email))) throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.");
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
      await consumeCode(latest, sha256(`verify:${address}:${code}`));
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
      if (user.accountRemovedAt) throw await removed(user);
      if (user.suspendedAt) throw suspendedError(); // only after the right password, so it reveals nothing to a guesser
      user.failedLogins = 0;
      user.lockedUntil = null;
      await user.save();
      await startSession(res, user);
      ok(res, { user: publicUser(user) });
    }),
  );

  /**
   * A removed Tutor appeals from the sign-in page (owner's request, 2026-12-28). They have no session, so the token given
   * after a correct sign-in stands for them. It works once, for an hour, and for nothing else.
   */
  router.post(
    "/account-appeal",
    handler(async (req, res) => {
      const { token, message } = parse(accountAppealBody, req.body);
      const found = await AuthToken.findOne({ type: "appeal", hash: sha256(`appeal:${token}`), usedAt: null, expiresAt: { $gt: new Date() } });
      if (!found) throw new ApiError(400, "TOKEN_INVALID", "This form has expired. Sign in again to open a new one.");
      const user = await User.findById(found.userId);
      if (!user?.accountRemovedAt) throw new ApiError(409, "CONFLICT", "Your account is open again. Sign in to continue.");
      const state = await removalOf(user);
      if (!state.canAppeal) throw new ApiError(409, "CANNOT_APPEAL", state.why);
      const number = state.items.length + 1;
      try {
        await AccountAppeal.create({ userId: user._id, removedAt: user.accountRemovedAt, number, message });
      } catch (error) {
        throw error?.code === 11000 ? new ApiError(409, "CANNOT_APPEAL", "Your appeal is waiting for a decision.") : error;
      }
      await AuthToken.updateOne({ _id: found._id }, { usedAt: new Date() });
      await notify(await adminIdList(), { category: "account", title: `Account appeal ${number} of 2: ${user.name}`, body: message, href: "/admin/appeals" });
      await recordActivity(user._id, "Appealed the removal of the account");
      ok(res, await removalOf(user), 201);
    }),
  );

  /** Whether Google sign-in is set up, and what the web app needs to start it (the client id is public). */
  router.get("/google/config", (req, res) => ok(res, google.enabled ? { enabled: true, clientId: google.clientId, redirectUri: google.redirectUri } : { enabled: false }));

  /**
   * Sign in with Google: the web app sends the one-time code and its PKCE verifier. A known Google account signs in; an
   * existing account with the same (Google-verified) email is linked; otherwise a new Student account is created. Google has
   * verified the address, so the account counts as verified. New accounts get a random password: "Forgot password" sets one.
   */
  router.post(
    "/google",
    handler(async (req, res) => {
      if (!google.enabled) throw new ApiError(503, "GOOGLE_UNAVAILABLE", "Sign-in with Google is not set up on this server.");
      const { code, verifier } = parse(z.object({ code: z.string().min(1).max(2048), verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/, "Google sign-in did not complete. Please try again.") }), req.body);
      const profile = await google.profileFromCode(code, verifier);
      let user = (await User.findOne({ googleId: profile.googleId })) ?? (await User.findOne({ email: profile.email }));
      const created = !user;
      if (user?.googleId && user.googleId !== profile.googleId) throw new ApiError(409, "GOOGLE_MISMATCH", "This account is linked to a different Google account. Sign in with your password instead.");
      if (user?.lockedUntil && user.lockedUntil > new Date()) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many failed sign-in attempts. Try again in 15 minutes.");
      if (user?.accountRemovedAt) throw await removed(user);
      if (user?.suspendedAt) throw suspendedError();
      if (user) {
        const linking = !user.googleId;
        // An unverified account may have been registered by someone else with this address before its owner arrived
        // (pre-hijacking). The owner has now proved the address through Google, so whatever that registrant set up ends:
        // the password is replaced with an unknown one ("Forgot password" sets a new one), sessions and pending links end.
        const takeover = linking && !user.emailVerified;
        user.set({ googleId: profile.googleId, emailVerified: true, failedLogins: 0, lockedUntil: null, ...(takeover && { passwordHash: await hashPassword(randomToken()) }) });
        await user.save();
        if (takeover) {
          await AuthToken.updateMany({ userId: user._id, usedAt: null }, { usedAt: new Date() });
          user = await endAllSessions(user._id);
        }
        if (linking) await recordActivity(user._id, "Linked a Google account for sign-in");
      } else {
        if (await emailReserved(profile.email)) throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.");
        user = await User.create({ name: profile.name, email: profile.email, googleId: profile.googleId, emailVerified: true, passwordHash: await hashPassword(randomToken()) });
        await recordActivity(user._id, "Created an account with Google");
      }
      await startSession(res, user);
      ok(res, { user: publicUser(user), created });
    }),
  );

  /** Rotates the refresh token. Presenting an already-used token revokes every session of that user. */
  router.post(
    "/refresh",
    requireAllowedOrigin(config), // the refresh cookie would otherwise let another site rotate (and so end) the session
    handler(async (req, res) => {
      const presented = req.cookies?.[REFRESH_COOKIE];
      const hash = presented ? sha256(presented) : null;
      const now = new Date();
      // Atomic rotation: only one request can revoke a live session.
      let session = hash && (await Session.findOneAndUpdate({ refreshHash: hash, revokedAt: null, expiresAt: { $gt: now } }, { revokedAt: now, revokedReason: "rotated" }));
      if (!session) {
        const known = hash && (await Session.findOne({ refreshHash: hash }));
        // The same token again within the grace period is the owner's own duplicate, not a copy: two tabs whose 15-minute
        // sign-in ran out together, or an answer lost to a reload or a network drop. It gets a fresh session of its own.
        // Never after the family was signed out, and only a few times per token (counted atomically).
        let duplicate = null;
        // A family that was signed out, already answered for theft, or begun before a sign-out-everywhere or password change
        // is over: its tokens only ever get a 401, so a stale copy cannot sign the owner out of their other devices.
        const live =
          known?.revokedReason === "rotated" &&
          known.expiresAt > now &&
          !(await Session.exists({ $and: [inFamily(familyOf(known)), { $or: [{ familyEndedAt: { $ne: null } }, { revokedReason: { $in: ["ended", "reuse"] } }] }] })) &&
          (known.sessionVersion ?? 0) === ((await User.findById(known.userId, { sessionVersion: 1 }))?.sessionVersion ?? 0);
        // The same token again within the grace period is the owner's own duplicate, not a copy: two tabs whose 15-minute
        // sign-in ran out together, or an answer lost to a reload or a network drop. It gets a fresh session of its own,
        // only a few times per token (counted atomically).
        if (live && now - known.revokedAt < REFRESH_GRACE) {
          duplicate = await Session.findOneAndUpdate({ _id: known._id, graceCount: { $lt: MAX_GRACE_RENEWALS } }, { $inc: { graceCount: 1 } });
        }
        if (duplicate) session = duplicate;
        else {
          // Otherwise a replaced token of a live sign-in shown again means it was copied: end every session of that user and
          // raise sessionVersion, so sign-ins already handed out stop too.
          if (live) {
            await Session.updateMany({ userId: known.userId, revokedAt: null }, { revokedAt: now, revokedReason: "reuse" });
            await User.updateOne({ _id: known.userId }, { $inc: { sessionVersion: 1 } });
          }
          if (known) clearSession(res);
          throw new ApiError(401, "UNAUTHENTICATED", known ? "Your session has ended. Sign in again." : "Sign in to continue.");
        }
      }
      const user = await User.findById(session.userId);
      if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
      if (user.suspendedAt) {
        clearSession(res);
        throw suspendedError();
      }
      if ((session.sessionVersion ?? 0) !== (user.sessionVersion ?? 0)) {
        clearSession(res); // begun before a sign-out-everywhere or password change
        throw new ApiError(401, "UNAUTHENTICATED", "Your session has ended. Sign in again.");
      }
      await startSession(res, user, familyOf(session));
      ok(res, { user: publicUser(user) });
    }),
  );

  router.post(
    "/logout",
    authenticate(config),
    requireCsrf,
    handler(async (req, res) => {
      const presented = req.cookies?.[REFRESH_COOKIE];
      // End the whole sign-in (this token and any it replaced or that replaced it), so no recently replaced token can renew it.
      const current = presented ? await Session.findOne({ refreshHash: sha256(presented), userId: req.user._id }) : null;
      if (current) {
        const family = inFamily(familyOf(current));
        const at = new Date();
        await Session.updateMany(family, { familyEndedAt: at }); // every row, replaced ones too: see startSession
        await Session.updateMany({ ...family, revokedAt: null }, { revokedAt: at, revokedReason: "ended" });
      }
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
      if (user && isManagedStaff(user)) {
        // Checker passwords are set by the Admin; the email says so instead of sending a reset link.
        await mailer.send({ to: user.email, kind: "notification", title: "Content Checker passwords are reset by the administrator", body: "Forgot your password? Ask the administrator, who will set a new one for you.", href: null }).catch(() => console.error("Email delivery failed (staff reset)."));
      } else if (user) {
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

  // Code guesses are also limited per user across codes, not only per code.
  const confirmLimit = rateLimit({ windowMs: 15 * MINUTE, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (req) => String(req.user._id), handler: (_req, res) => res.status(429).json({ success: false, error: { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts. Try again in 15 minutes." } }) });

  /*
   * Change the password while signed in (M2-FE-4), in two steps: the current password asks for a 6-digit code sent to the
   * account's email (owner's request, 2026-12-12), then the code and the new password change it. Every other session is
   * signed out and this one gets fresh tokens.
   */
  router.post(
    "/change-password/code",
    authenticate(config),
    ownCredentials("password"),
    requireCsrf,
    handler(async (req, res) => {
      const { currentPassword } = parse(passwordCodeBody, req.body);
      const user = req.user;
      await confirmPassword(user, currentPassword, "currentPassword");
      if (!(await takeQuota(user._id, "codeQuota", MAX_CODES_PER_HOUR, 60 * MINUTE))) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many codes requested. Try again in an hour.");
      const code = randomCode();
      await issueToken("password", user, `${user._id}:${code}`, CODE_TTL);
      try {
        await mailer.send({ to: user.email, kind: "password-change", code });
      } catch {
        console.error("Email delivery failed (password-change).");
        throw new ApiError(502, "EMAIL_FAILED", "We couldn't send the code to your email. Try again in a moment.");
      }
      ok(res, { sentTo: user.email });
    }),
  );

  router.post(
    "/change-password",
    authenticate(config),
    ownCredentials("password"),
    requireCsrf,
    confirmLimit,
    handler(async (req, res) => {
      const body = parse(changePasswordBody, req.body);
      const user = req.user;
      // Counted like a failed sign-in: a stolen session must not be able to guess the current password.
      await confirmPassword(user, body.currentPassword, "currentPassword");
      const latest = await AuthToken.findOne({ type: "password", userId: user._id, usedAt: null }).sort({ createdAt: -1 });
      await consumeCode(latest, sha256(`password:${user._id}:${body.code}`));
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

  /*
   * Changing the account email (M2-FE-4). The password confirms it is the owner; a code sent to the new address proves
   * they control it. Only then does the email change: every other device is signed out, outstanding reset links end, and
   * the old address is told, so a hijacked session cannot quietly take the account over.
   */
  const latestEmailToken = (userId) => AuthToken.findOne({ type: "email", userId, usedAt: null }).sort({ createdAt: -1 });
  async function sendEmailChangeCode(user, newEmail) {
    if (!(await takeQuota(user._id, "codeQuota", MAX_CODES_PER_HOUR, 60 * MINUTE))) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many codes requested. Try again in an hour.");
    const code = randomCode();
    await issueToken("email", user, `${user._id}:${newEmail}:${code}`, CODE_TTL, { newEmail });
    await mailer.send({ to: newEmail, kind: "email-change", code }); // a failure here is reported: the user is signed in and can retry
  }

  router.get(
    "/change-email",
    authenticate(config),
    handler(async (req, res) => {
      const pending = await latestEmailToken(req.user._id);
      ok(res, { pendingEmail: pending && pending.expiresAt > new Date() ? pending.newEmail : null });
    }),
  );

  router.post(
    "/change-email",
    authenticate(config),
    ownCredentials("email"),
    requireCsrf,
    handler(async (req, res) => {
      const body = parse(changeEmailBody, req.body);
      const user = req.user;
      if (body.newEmail === user.email) throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", { newEmail: "This is already your email address." });
      await confirmPassword(user, body.password, "password");
      if ((await User.exists({ email: body.newEmail })) || (await emailReserved(body.newEmail, user._id))) throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", { newEmail: "Another account already uses this email address." });
      try {
        await sendEmailChangeCode(user, body.newEmail);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        console.error("Email delivery failed (email-change).");
        throw new ApiError(502, "EMAIL_FAILED", "We couldn't send the code to that address. Check it and try again.");
      }
      ok(res, { pendingEmail: body.newEmail });
    }),
  );

  router.post(
    "/change-email/resend",
    authenticate(config),
    ownCredentials("email"),
    requireCsrf,
    handler(async (req, res) => {
      const pending = await latestEmailToken(req.user._id);
      if (!pending || pending.expiresAt <= new Date()) throw new ApiError(400, "TOKEN_EXPIRED", "This request has expired. Enter your new email and password again.");
      try {
        await sendEmailChangeCode(req.user, pending.newEmail);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        console.error("Email delivery failed (email-change).");
        throw new ApiError(502, "EMAIL_FAILED", "We couldn't send the code. Try again in a moment.");
      }
      ok(res, { pendingEmail: pending.newEmail });
    }),
  );

  router.delete(
    "/change-email",
    authenticate(config),
    requireCsrf,
    handler(async (req, res) => {
      await AuthToken.updateMany({ type: "email", userId: req.user._id, usedAt: null }, { usedAt: new Date() });
      ok(res);
    }),
  );


  router.post(
    "/change-email/confirm",
    authenticate(config),
    ownCredentials("email"),
    requireCsrf,
    confirmLimit,
    handler(async (req, res) => {
      const { code } = parse(codeBody, req.body);
      const user = req.user;
      const latest = await latestEmailToken(user._id);
      await consumeCode(latest, sha256(`email:${user._id}:${latest?.newEmail}:${code}`));
      if (await emailReserved(latest.newEmail, user._id)) throw new ApiError(409, "EMAIL_TAKEN", "Another account started using this email address. Choose a different one.");
      const oldEmail = user.email;
      let changed;
      try {
        // The linked Google account belongs to the old address, so it stops signing in here; Google can be linked again from the new one.
        changed = await User.findOneAndUpdate({ _id: user._id, email: oldEmail }, { email: latest.newEmail, emailVerified: true, googleId: null }, { returnDocument: "after" });
      } catch (error) {
        if (error?.code === 11000) throw new ApiError(409, "EMAIL_TAKEN", "Another account started using this email address. Choose a different one.");
        throw error;
      }
      if (!changed) throw new ApiError(409, "CONFLICT", "Your email changed in the meantime. Reload the page and try again.");
      await AuthToken.updateMany({ userId: user._id, type: { $in: ["reset", "email"] }, usedAt: null }, { usedAt: new Date() }); // links sent to the old address end
      const fresh = await endAllSessions(user._id);
      await startSession(res, fresh);
      await recordActivity(user._id, "Changed email address");
      // The old address gets a single-use link to undo the change, so a hijacked session cannot keep the account.
      const revert = randomToken();
      await AuthToken.create({ type: "revert", userId: user._id, hash: sha256(`revert:${revert}`), expiresAt: new Date(Date.now() + REVERT_TTL), newEmail: oldEmail });
      await deliver({ to: oldEmail, kind: "email-changed", newEmail: fresh.email, token: revert });
      ok(res, { user: publicUser(fresh) });
    }),
  );

  /**
   * "This wasn't me": restores the previous email from the link sent to it, ends every session, cancels pending changes
   * and sends a password reset link to the restored address, since whoever changed the email may know the password.
   */
  router.post(
    "/revert-email",
    handler(async (req, res) => {
      const { token } = parse(tokenBody, req.body);
      const found = await AuthToken.findOne({ type: "revert", hash: sha256(`revert:${token}`), usedAt: null, expiresAt: { $gt: new Date() } });
      if (!found) throw new ApiError(400, "TOKEN_INVALID", "This link is invalid, expired or has already been used.");
      // Restore the address and lock out whoever changed it: the password is replaced with an unknown one, so only the
      // reset link mailed to the restored address gives access again. The link is spent only once this has worked.
      let user;
      try {
        user = await User.findOneAndUpdate(
          { _id: found.userId },
          // A Google account linked while the intruder held the address is unlinked too.
          { email: found.newEmail, emailVerified: true, googleId: null, passwordHash: await hashPassword(randomToken()), failedLogins: 0, lockedUntil: null },
          { returnDocument: "after" },
        );
      } catch (error) {
        if (error?.code === 11000) throw new ApiError(409, "EMAIL_TAKEN", "Another account now uses that address, so it can't be restored. Contact the administrator.");
        throw error;
      }
      if (!user) throw new ApiError(400, "TOKEN_INVALID", "This account no longer exists.");
      // Spend this link and any made after it. Older links stay valid, so a later change by an intruder cannot cancel the
      // owner's original undo link. Pending email changes and reset links end.
      await AuthToken.updateMany({ userId: user._id, type: "revert", usedAt: null, createdAt: { $gte: found.createdAt } }, { usedAt: new Date() });
      await AuthToken.updateMany({ userId: user._id, type: { $in: ["reset", "email"] }, usedAt: null }, { usedAt: new Date() });
      await endAllSessions(user._id);
      const reset = randomToken();
      await issueToken("reset", user, reset, RESET_TTL);
      await deliver({ to: user.email, kind: "reset", token: reset });
      await recordActivity(user._id, "Restored the previous email address");
      ok(res, { email: user.email });
    }),
  );

  return router;
}
