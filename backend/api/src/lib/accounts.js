import { AccountAppeal, Content, Session, User } from "../models/index.js";
import { nextAppeal } from "./appeals.js";
import { ApiError } from "./errors.js";

const UP = ["Submitted", "WithChecker", "AwaitingAdmin", "Published"]; // drafts and returned items are not visible to anyone else

/**
 * Removing a Tutor's account (owner's request, 2026-12-28; M1-FE-4): the account is closed (no sign-in, every session ends)
 * and everything they published or sent for review comes down with it. Nothing is deleted, so an accepted appeal or the
 * Admin's own change of mind brings all of it back exactly as it was. Content that had been removed earlier stays removed.
 */
export async function removeAccount(user, adminId, reason) {
  const now = new Date();
  // One step in the database, on the account as it is now: of two Admins only one removes it, and a suspension made a
  // moment ago is kept. The reason is a literal, since "$" starts a field name in this kind of update.
  const updated = await User.findOneAndUpdate(
    { _id: user._id, accountRemovedAt: null },
    [
      {
        $set: {
          suspendedBefore: { at: { $ifNull: ["$suspendedAt", null] }, reason: { $cond: [{ $ifNull: ["$suspendedAt", false] }, { $ifNull: ["$suspendReason", ""] }, ""] } },
          suspendedAt: now,
          suspendReason: { $literal: reason },
          accountRemovedAt: now,
          sessionVersion: { $add: [{ $ifNull: ["$sessionVersion", 0] }, 1] },
        },
      },
    ],
    { returnDocument: "after", updatePipeline: true },
  );
  if (!updated) throw new ApiError(409, "CONFLICT", "This account is already removed.");
  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: now, revokedReason: "ended" });
  for (const status of UP) {
    // A review in progress ends: the Checker's place is freed, and after a restore the item waits to be forwarded again.
    const review = status === "WithChecker" ? { checkerId: null, assignedAt: null, reviewedLessons: [] } : {};
    await Content.updateMany({ ownerId: user._id, status }, { ...review, preparingSince: null, status: "Removed", previousStatus: status === "WithChecker" ? "Submitted" : status, removedAt: now, removedBy: adminId, removalReason: reason, removedWithAccount: true });
  }
  return updated;
}

/**
 * Reopens a removed account with the content that came down with it. An appeal still waiting is answered by this. A
 * suspension from before the removal was a separate decision, so it is put back: only Reactivate lifts it.
 * `removedAt` is the removal being undone: when that is no longer the current one, nothing changes and the answer is null.
 */
export async function restoreAccount(userId, adminId, removedAt) {
  const updated = await User.findOneAndUpdate(
    { _id: userId, accountRemovedAt: removedAt },
    [
      {
        $set: {
          suspendedAt: { $ifNull: ["$suspendedBefore.at", null] },
          suspendReason: { $ifNull: ["$suspendedBefore.reason", ""] },
          accountRemovedAt: null,
          suspendedBefore: { at: null, reason: "" },
        },
      },
    ],
    { returnDocument: "after", updatePipeline: true },
  );
  if (!updated) return null;
  for (const status of UP) {
    await Content.updateMany({ ownerId: userId, status: "Removed", removedWithAccount: true, removedAt, previousStatus: status }, { status, previousStatus: null, removedAt: null, removedBy: null, removalReason: null, removedWithAccount: false });
  }
  await AccountAppeal.updateMany({ userId, status: "Pending" }, { status: "Restored", decisionReason: "The administrator reopened the account.", decidedBy: adminId, decidedAt: new Date() });
  return updated;
}

/** Why the account was removed, the appeals so far, and whether another may be sent now. */
export async function removalOf(user) {
  const appeals = await AccountAppeal.find({ userId: user._id, removedAt: user.accountRemovedAt }).sort({ createdAt: 1 });
  return {
    reason: user.suspendReason,
    removedAt: user.accountRemovedAt.toISOString(),
    ...nextAppeal(user.accountRemovedAt, appeals),
    items: appeals.map((a) => ({ id: String(a._id), number: a.number, message: a.message, status: a.status, decisionReason: a.decisionReason, decidedAt: a.decidedAt?.toISOString() ?? null })),
  };
}

/** The answer to a correct sign-in on a removed account: the reason and a short-lived token that can only send an appeal. */
export const removedError = async (user, token) =>
  new ApiError(403, "ACCOUNT_REMOVED", "Your account was removed by an administrator.", { token, ...(await removalOf(user)) });
