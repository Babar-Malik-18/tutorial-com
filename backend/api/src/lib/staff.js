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

/**
 * How much of a Checker's limit an item takes (owner's decision, 2026-12-15): a video is 1; a course counts its lessons, up
 * to the whole limit. So a course of CHECKER_LIMIT or more lessons is the Checker's only task until it goes back to the Admin,
 * and a Checker reviews at most CHECKER_LIMIT videos at a time, as before.
 */
export const lessonCount = (c) => (c.sections ?? []).reduce((n, s) => n + (s?.lessons?.length ?? 0), 0);
export const reviewWeight = (c) => (c.type === "Course" ? Math.min(CHECKER_LIMIT, Math.max(1, lessonCount(c))) : 1);
export const noWork = Object.freeze({ load: 0, videos: 0, courses: 0 });

/** What each Checker is reviewing now, by id: { load, videos, courses }. `exclude` leaves one item out (it is being reassigned). */
export async function checkerWork(ids, { exclude = null } = {}) {
  const items = await Content.find({ status: "WithChecker", checkerId: { $in: ids }, ...(exclude ? { _id: { $ne: exclude } } : {}) }).select("type sections checkerId");
  const out = new Map();
  for (const c of items) {
    const key = String(c.checkerId);
    const w = out.get(key) ?? { ...noWork };
    w.load += reviewWeight(c);
    if (c.type === "Course") w.courses += 1;
    else w.videos += 1;
    out.set(key, w);
  }
  return out;
}

/** A Checker's row for the Admin: the weighted load, what it is made of, and whether a course fills it. */
export const workView = (w = noWork) => ({ load: w.load, videos: w.videos, courses: w.courses, courseFull: w.courses > 0 && w.load >= CHECKER_LIMIT });

/** How many limit points each Checker is using now, by id. */
export async function checkerLoads(ids, options) {
  return new Map([...(await checkerWork(ids, options))].map(([id, w]) => [id, w.load]));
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
