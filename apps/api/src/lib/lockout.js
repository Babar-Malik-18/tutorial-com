import { User } from "../models/index.js";
import { ApiError, badRequest } from "./errors.js";
import { verifyPassword } from "./security.js";

export const MAX_FAILED = 5;
export const LOCK_MS = 15 * 60_000;

/**
 * Confirms a signed-in user's password before a sensitive change (password, email, account deletion).
 * Each attempt is reserved atomically before the check, so parallel guesses cannot slip past the limit; five wrong
 * answers lock the account for 15 minutes, sharing the counter with sign-in. A right answer clears the counter.
 * `field` names the form field the error belongs to.
 */
export async function confirmPassword(user, password, field = "password") {
  const now = new Date();
  const reserved = await User.findOneAndUpdate(
    { _id: user._id, failedLogins: { $lt: MAX_FAILED }, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
    { $inc: { failedLogins: 1 } },
    { returnDocument: "after" },
  );
  if (!reserved) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many failed attempts. Try again in 15 minutes.");
  if (!(await verifyPassword(password, user.passwordHash))) {
    if (reserved.failedLogins >= MAX_FAILED) await User.updateOne({ _id: user._id }, { lockedUntil: new Date(Date.now() + LOCK_MS), failedLogins: 0 });
    throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", { [field]: field === "currentPassword" ? "That is not your current password." : "That is not your password." });
  }
  await User.updateOne({ _id: user._id }, { failedLogins: 0, lockedUntil: null });
}
