import { Content, User, Warning } from "../models/index.js";
import { forbidden } from "./errors.js";

/** A Content Checker reviews at most this many items at once (owner's decision, 2026-12-13). */
export const CHECKER_LIMIT = 5;
/** Active warnings at which the super admin is asked to decide about a Checker. */
export const WARNING_LIMIT = 3;

/** Admins and Checkers other than the super admin: their password and email are managed by the super admin. */
export const isManagedStaff = (user) => !user.superAdmin && (user.roles.includes("admin") || user.roles.includes("checker"));

/** Refuses a self-service credential change for managed staff, with the way to ask for one instead. */
export function refuseManagedStaff(user, what) {
  if (isManagedStaff(user)) throw forbidden(`Staff accounts can't change their own ${what}. Send a request to the super admin from Account settings.`);
}

export const superAdminIds = async () => (await User.find({ superAdmin: true }).select("_id")).map((u) => u._id);
/** Admins who moderate (every Admin except the super admin, who only forwards or skips). */
export const moderatingAdmins = () => User.find({ roles: "admin", superAdmin: { $ne: true }, staffRemovedAt: null, suspendedAt: null }).sort({ name: 1 });

/** How many items each Checker is reviewing now, by id. */
export async function checkerLoads(ids) {
  const rows = await Content.aggregate([{ $match: { status: "WithChecker", checkerId: { $in: ids } } }, { $group: { _id: "$checkerId", n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

export async function activeWarnings(ids) {
  const rows = await Warning.aggregate([{ $match: { checkerId: { $in: ids }, clearedAt: null } }, { $group: { _id: "$checkerId", n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}
