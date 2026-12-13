import { Content, User, Warning } from "../models/index.js";
import { forbidden } from "./errors.js";

/**
 * Staff governance (owner's decisions, 2026-12-13, revised the same day: there is no super admin; the Admin manages the
 * Content Checkers and makes every content decision).
 */

/** A Content Checker reviews at most this many items at once. */
export const CHECKER_LIMIT = 5;
/** Warning levels and their weight. At WARNING_LIMIT active points the Admin is asked to decide: keep (clearing them) or remove. */
export const WARNING_LEVELS = { warning: 1, serious: 2, critical: 3 };
export const WARNING_LIMIT = 3;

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

/** Active warning points per Checker id (warning 1, serious 2, critical 3), and the count of active warnings. */
export async function activeWarnings(ids) {
  const rows = await Warning.find({ checkerId: { $in: ids }, clearedAt: null }).select("checkerId level");
  const out = new Map();
  for (const w of rows) {
    const id = String(w.checkerId);
    const now = out.get(id) ?? { count: 0, points: 0 };
    out.set(id, { count: now.count + 1, points: now.points + (WARNING_LEVELS[w.level] ?? 1) });
  }
  return out;
}
