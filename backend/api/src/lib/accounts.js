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
  for (const status of UP) {
    // A review in progress ends: the Checker's place is freed, and after a restore the item waits to be forwarded again.
    const review = status === "WithChecker" ? { checkerId: null, assignedAt: null, reviewedLessons: [] } : {};
    await Content.updateMany({ ownerId: user._id, status }, { ...review, status: "Removed", previousStatus: status === "WithChecker" ? "Submitted" : status, removedAt: now, removedBy: adminId, removalReason: reason, removedWithAccount: true });
  }
  const updated = await User.findOneAndUpdate({ _id: user._id }, { suspendedAt: now, suspendReason: reason, accountRemovedAt: now, suspendedBefore: { at: user.suspendedAt, reason: user.suspendedAt ? user.suspendReason : "" }, $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: now, revokedReason: "ended" });
  return updated;
}

/**
 * Reopens a removed account with the content that came down with it. An appeal still waiting is answered by this. A
 * suspension from before the removal was a separate decision, so it is put back: only Reactivate lifts it.
 */
export async function restoreAccount(userId, adminId) {
  for (const status of UP) {
    await Content.updateMany({ ownerId: userId, status: "Removed", removedWithAccount: true, previousStatus: status }, { status, previousStatus: null, removedAt: null, removedBy: null, removalReason: null, removedWithAccount: false });
  }
  await AccountAppeal.updateMany({ userId, status: "Pending" }, { status: "Restored", decisionReason: "The administrator reopened the account.", decidedBy: adminId, decidedAt: new Date() });
  const before = (await User.findById(userId))?.suspendedBefore;
  return User.findOneAndUpdate({ _id: userId }, { suspendedAt: before?.at ?? null, suspendReason: before?.reason ?? "", accountRemovedAt: null, suspendedBefore: { at: null, reason: "" } }, { returnDocument: "after" });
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
