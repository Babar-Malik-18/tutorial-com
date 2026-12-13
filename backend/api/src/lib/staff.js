import { Content, Session, User, Warning } from "../models/index.js";
import { forbidden } from "./errors.js";

/**
 * Staff governance (owner's decisions, 2026-12-13, revised the same day: there is no super admin; the Admin manages the
 * Content Checkers and makes every content decision).
 */

/** A Content Checker reviews at most this many items at once. */
export const CHECKER_LIMIT = 5;
/**
 * Warnings (owner's decision, 2026-12-13): every warning is one point. The active count sets the stage: 1 Warning,
 * 2 Critical warning, 3 Serious warning, and the 4th suspends the Checker automatically. Removing a warning lowers the stage;
 * below 4 a suspension caused by warnings is lifted.
 */
export const WARNING_STAGES = ["none", "warning", "critical", "serious", "suspended"];
export const WARNING_LIMIT = 4;
export const warningStage = (count) => WARNING_STAGES[Math.min(Math.max(count, 0), WARNING_LIMIT)];

/** Content Checkers can't change their own password or email: an Admin does it for them. Admins manage their own. */
export const isManagedStaff = (user) => user.roles.includes("checker") && !user.roles.includes("admin");

/** Refuses a self-service credential change for a Checker, with the way to ask for one instead. */
export function refuseManagedStaff(user, what) {
  if (isManagedStaff(user)) throw forbidden(`Content Checkers can't change their own ${what}. Send a request to the administrator from Account settings.`);
}

/** Active, not removed Admins: they receive staff and moderation notifications. */
export const activeAdmins = () => User.find({ roles: "admin", staffRemovedAt: null, suspendedAt: null }).sort({ name: 1 });
export const adminIdList = async () => (await activeAdmins()).map((u) => u._id);

/** How many items each Checker is reviewing now, by id. */
export async function checkerLoads(ids) {
  const rows = await Content.aggregate([{ $match: { status: "WithChecker", checkerId: { $in: ids } } }, { $group: { _id: "$checkerId", n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

/** Active warnings per Checker id: the count (one point each) and the stage it gives. */
export async function activeWarnings(ids) {
  const rows = await Warning.aggregate([{ $match: { checkerId: { $in: ids }, clearedAt: null } }, { $group: { _id: "$checkerId", n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [String(r._id), { count: r.n, stage: warningStage(r.n) }]));
}
export const noWarnings = { count: 0, stage: "none" };

/** At WARNING_LIMIT active warnings the Checker is suspended: signed out, and their reviews go back to the Admin. */
export async function suspendForWarnings(user) {
  const now = new Date();
  await Content.updateMany({ checkerId: user._id, status: "WithChecker" }, { status: "Submitted", checkerId: null });
  await User.updateOne({ _id: user._id }, { suspendedAt: now, suspendReason: `Suspended automatically after ${WARNING_LIMIT} warnings`, warningSuspended: true, $inc: { sessionVersion: 1 } });
  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: now, revokedReason: "ended" });
}

/** Lifts a suspension that warnings caused, once fewer than WARNING_LIMIT stay active. Removal from staff is untouched. */
export async function liftWarningSuspension(user) {
  const { count } = (await activeWarnings([user._id])).get(String(user._id)) ?? noWarnings;
  if (!user.warningSuspended || count >= WARNING_LIMIT) return false;
  await User.updateOne({ _id: user._id }, user.staffRemovedAt ? { warningSuspended: false } : { suspendedAt: null, suspendReason: "", warningSuspended: false });
  return !user.staffRemovedAt;
}
