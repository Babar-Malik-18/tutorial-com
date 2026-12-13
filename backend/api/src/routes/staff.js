import { Router } from "express";
import { z } from "zod";
import { Activity, AuthToken, Content, Session, StaffRequest, User, Warning } from "../models/index.js";
import { WARNING_LIMIT } from "../lib/staff.js";
import { authenticate, publicUser, requireCsrf, requireRole } from "../lib/auth.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { passwordIssues } from "../lib/password.js";
import { hashPassword } from "../lib/security.js";

/**
 * Staff management (owner's request, 2026-12-12): the super admin adds, edits, removes and restores Admin and Content
 * Checker accounts, sets a temporary password, records each one's monthly salary, and sees what each has been doing
 * (reviews, decisions and the activity log). Only the super admin may use these routes; the super admin account itself is
 * created on the server (npm run create-account with ACCOUNT_ROLE=superadmin) and can't be removed or demoted here.
 */
const STAFF_ROLES = ["admin", "checker"];
const MAX_SALARY_MINOR = 100_000_00; // $100,000 a month: a sanity limit, not a policy
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown account.") });
const password = z.string().superRefine((value, ctx) => {
  const issues = passwordIssues(value);
  if (issues.length) ctx.addIssue({ code: "custom", message: `Password needs ${issues.join(", ")}.` });
});
const salary = z.number().int("Enter the salary in whole cents.").min(0, "The salary can't be negative.").max(MAX_SALARY_MINOR, "That salary is too high.").nullable();
const createBody = z.object({
  name: z.string().trim().min(2, "Enter the full name.").max(100, "Keep the name under 100 characters."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  role: z.enum(STAFF_ROLES, "Choose Admin or Content Checker."),
  password,
  salaryMinor: salary.optional(),
});
const updateBody = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254).optional(),
  name: z.string().trim().min(2, "Enter the full name.").max(100, "Keep the name under 100 characters.").optional(),
  role: z.enum(STAFF_ROLES, "Choose Admin or Content Checker.").optional(),
  salaryMinor: salary.optional(),
});
const reason = z.string().trim().min(10, "Give a reason of at least 10 characters.").max(300, "Keep the reason under 300 characters.");
const removeBody = z.object({ reason });
const clearBody = z.object({ reason });
const decideBody = z.object({ status: z.enum(["Done", "Declined"], "Choose Done or Declined."), response: z.string().trim().max(1000, "Keep the reply under 1000 characters.").default("") });
const passwordBody = z.object({ password });

const DAY = 24 * 60 * 60 * 1000;
const KIND_LABEL = { password: "password", email: "email", checkers: "more Content Checkers" };

export const requestView = (r, from) => ({
  id: String(r._id),
  kind: r.kind,
  message: r.message,
  newEmail: r.newEmail ?? null,
  count: r.count ?? null,
  status: r.status,
  response: r.response ?? null,
  createdAt: r.createdAt?.toISOString() ?? null,
  decidedAt: r.decidedAt?.toISOString() ?? null,
  from: from ? { id: String(from._id), name: from.name, email: from.email, role: from.roles.includes("admin") ? "admin" : "checker" } : null,
});

export const warningView = (w) => ({
  id: String(w._id),
  reason: w.reason,
  adminName: w.adminName,
  createdAt: w.createdAt?.toISOString() ?? null,
  clearedAt: w.clearedAt?.toISOString() ?? null,
  clearReason: w.clearReason ?? null,
});

function requireSuperAdmin(req, _res, next) {
  if (!req.user.superAdmin) return next(forbidden("Only the super admin can manage staff accounts."));
  next();
}

const roleOf = (u) => (u.superAdmin ? "superadmin" : u.roles.includes("admin") ? "admin" : "checker");
const iso = (d) => (d ? d.toISOString() : null);

/** One staff member as the super admin sees them, with what they have been doing. */
async function staffView(u) {
  const since = new Date(Date.now() - 30 * DAY);
  const [assigned, reviewed, actions30, lastAction, lastSession, warnings] = await Promise.all([
    Content.countDocuments({ checkerId: u._id, status: "WithChecker" }),
    Content.countDocuments({ checkerId: u._id, reviewedAt: { $ne: null } }),
    Activity.countDocuments({ userId: u._id, createdAt: { $gte: since } }),
    Activity.findOne({ userId: u._id }).sort({ createdAt: -1 }).select("createdAt"),
    Session.findOne({ userId: u._id }).sort({ updatedAt: -1 }).select("updatedAt"),
    Warning.countDocuments({ checkerId: u._id, clearedAt: null }),
  ]);
  const last = [lastAction?.createdAt, lastSession?.updatedAt].filter(Boolean).sort((a, b) => b - a)[0];
  return {
    ...publicUser(u),
    role: roleOf(u),
    createdAt: iso(u.createdAt),
    suspendedAt: iso(u.suspendedAt),
    suspendReason: u.suspendReason || "",
    removedAt: iso(u.staffRemovedAt),
    salaryMinor: u.salaryMinor ?? null,
    stats: { assigned, reviewed, actions30, lastActiveAt: iso(last), warnings, needsDecision: warnings >= WARNING_LIMIT },
  };
}

export function staffRouter({ config }) {
  const router = Router();
  router.use(authenticate(config), requireRole("admin"), requireSuperAdmin);

  router.get(
    "/",
    handler(async (_req, res) => {
      const staff = await User.find({ $or: [{ roles: { $in: STAFF_ROLES } }, { staffRemovedAt: { $ne: null } }] }).sort({ createdAt: 1 });
      ok(res, { staff: await Promise.all(staff.map(staffView)) });
    }),
  );

  /** A staff member that the super admin may change: never the super admin's own account. */
  const target = async (req) => {
    const { id } = parse(idParam, req.params);
    const user = await User.findById(id);
    if (!user || (!user.roles.some((r) => STAFF_ROLES.includes(r)) && !user.staffRemovedAt)) throw new ApiError(404, "NOT_FOUND", "This staff account no longer exists.");
    if (user.superAdmin) throw forbidden("The super admin account can't be changed here.");
    return user;
  };

  /** Requests from staff: new passwords or emails (they can't change their own) and Admins asking for more Checkers. */
  router.get(
    "/requests",
    handler(async (_req, res) => {
      const rows = await StaffRequest.find().sort({ status: -1, createdAt: -1 }).limit(200);
      const people = new Map((await User.find({ _id: { $in: rows.map((r) => r.fromId) } }).select("name email roles superAdmin")).map((u) => [String(u._id), u]));
      ok(res, { items: rows.map((r) => requestView(r, people.get(String(r.fromId)))) });
    }),
  );

  router.post(
    "/requests/:id/decide",
    requireCsrf,
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const input = parse(decideBody, req.body);
      if (input.status === "Declined" && input.response.length < 10) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields.", { response: "Tell them why (at least 10 characters)." });
      const updated = await StaffRequest.findOneAndUpdate({ _id: id, status: "Pending" }, { status: input.status, response: input.response || null, decidedBy: req.user._id, decidedAt: new Date() }, { returnDocument: "after" });
      if (!updated) throw new ApiError(409, "CONFLICT", "This request was already answered.");
      const from = await User.findById(updated.fromId).select("name email roles superAdmin");
      await notify(updated.fromId, { category: "account", title: `Your ${KIND_LABEL[updated.kind]} request was ${input.status === "Done" ? "completed" : "declined"}`, body: input.response, href: "/settings/account", email: true });
      await recordActivity(req.user._id, `${input.status === "Done" ? "Completed" : "Declined"} a ${KIND_LABEL[updated.kind]} request from ${from?.name ?? "a removed account"}`);
      ok(res, { request: requestView(updated, from) });
    }),
  );

  router.get(
    "/:id/warnings",
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const rows = await Warning.find({ checkerId: id }).sort({ createdAt: -1 });
      ok(res, { items: rows.map(warningView) });
    }),
  );

  /** The super admin keeps a warned Checker: active warnings are cleared, with the reason recorded. */
  router.post(
    "/:id/warnings/clear",
    requireCsrf,
    handler(async (req, res) => {
      const { reason: why } = parse(clearBody, req.body);
      const user = await target(req);
      const { modifiedCount } = await Warning.updateMany({ checkerId: user._id, clearedAt: null }, { clearedAt: new Date(), clearedBy: req.user._id, clearReason: why });
      if (!modifiedCount) throw new ApiError(409, "CONFLICT", "There are no active warnings to clear.");
      await recordActivity(req.user._id, `Cleared ${modifiedCount} warning(s) for ${user.name}: ${why}`);
      await notify(user._id, { category: "account", title: "The super admin cleared your warnings", body: why, href: "/checker" });
      ok(res, { member: await staffView(user) });
    }),
  );

  router.get(
    "/:id/activity",
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const user = await User.findById(id);
      if (!user) throw new ApiError(404, "NOT_FOUND", "This staff account no longer exists.");
      const items = await Activity.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50);
      ok(res, { items: items.map((a) => ({ id: String(a._id), text: a.text, at: iso(a.createdAt) })) });
    }),
  );

  router.post(
    "/",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(createBody, req.body);
      if (await User.exists({ email: input.email })) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields.", { email: "An account with this email already exists." });
      let user;
      try {
        user = await User.create({ name: input.name, email: input.email, roles: [input.role], passwordHash: await hashPassword(input.password), emailVerified: true, salaryMinor: input.salaryMinor ?? null });
      } catch (error) {
        if (error?.code === 11000) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields.", { email: "An account with this email already exists." });
        throw error;
      }
      await recordActivity(req.user._id, `Added ${input.role === "admin" ? "Admin" : "Content Checker"} ${user.name}`);
      await recordActivity(user._id, "Staff account created by the super admin");
      ok(res, { member: await staffView(user) }, 201);
    }),
  );

  router.patch(
    "/:id",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(updateBody, req.body);
      const user = await target(req);
      const changes = [];
      if (input.email !== undefined && input.email !== user.email) {
        // The super admin changes a staff member's email (they can't themselves); they are signed out and both addresses are told.
        if (await User.exists({ email: input.email, _id: { $ne: user._id } })) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields.", { email: "An account with this email already exists." });
        await notify(user._id, { category: "account", title: "The super admin changed your sign-in email", body: `Sign in with ${input.email} from now on.`, email: true });
        user.email = input.email;
        user.emailVerified = true;
        user.googleId = null;
        user.sessionVersion += 1;
        await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
        await AuthToken.updateMany({ userId: user._id, usedAt: null }, { usedAt: new Date() });
        changes.push("email");
      }
      if (input.name !== undefined && input.name !== user.name) {
        user.name = input.name;
        changes.push("name");
      }
      if (input.salaryMinor !== undefined && input.salaryMinor !== user.salaryMinor) {
        user.salaryMinor = input.salaryMinor;
        changes.push("salary");
      }
      if (input.role && roleOf(user) !== input.role && !user.staffRemovedAt) {
        // A role change keeps the account's student and tutor roles, and signs the person out so the new menu applies.
        user.roles = [...user.roles.filter((r) => !STAFF_ROLES.includes(r)), input.role];
        user.sessionVersion += 1;
        await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
        changes.push("role");
      }
      if (changes.length === 0) return ok(res, { member: await staffView(user) });
      try {
        await user.save();
      } catch (error) {
        if (error?.code === 11000) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields.", { email: "An account with this email already exists." });
        throw error;
      }
      await recordActivity(req.user._id, `Updated ${user.name}: ${changes.join(", ")}`);
      if (changes.includes("role")) await notify(user._id, { category: "account", title: `Your staff role is now ${input.role === "admin" ? "Admin" : "Content Checker"}`, href: "/login" });
      ok(res, { member: await staffView(user) });
    }),
  );

  router.post(
    "/:id/remove",
    requireCsrf,
    handler(async (req, res) => {
      const { reason } = parse(removeBody, req.body ?? {});
      const user = await target(req);
      if (user.staffRemovedAt) throw new ApiError(409, "CONFLICT", "This person is already removed from staff.");
      // Work in progress goes back to the Admins: content a removed Checker was reviewing returns to "Submitted".
      await Content.updateMany({ checkerId: user._id, status: "WithChecker" }, { status: "Submitted", checkerId: null });
      const now = new Date();
      const updated = await User.findOneAndUpdate(
        { _id: user._id },
        { staffRemovedAt: now, suspendedAt: now, suspendReason: reason, $inc: { sessionVersion: 1 } },
        { returnDocument: "after" },
      );
      await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: now, revokedReason: "ended" });
      await recordActivity(req.user._id, `Removed ${user.name} from staff: ${reason}`);
      ok(res, { member: await staffView(updated) });
    }),
  );

  router.post(
    "/:id/restore",
    requireCsrf,
    handler(async (req, res) => {
      const user = await target(req);
      if (!user.staffRemovedAt && !user.suspendedAt) throw new ApiError(409, "CONFLICT", "This person is already active.");
      const updated = await User.findOneAndUpdate({ _id: user._id }, { staffRemovedAt: null, suspendedAt: null, suspendReason: "" }, { returnDocument: "after" });
      await recordActivity(req.user._id, `Restored ${user.name} to staff`);
      await notify(user._id, { category: "account", title: "Your Tutorial.com staff account is active again", href: "/login", email: true });
      ok(res, { member: await staffView(updated) });
    }),
  );

  /** Sets a temporary password, for staff who can't receive email codes; every session of theirs ends. */
  router.post(
    "/:id/password",
    requireCsrf,
    handler(async (req, res) => {
      const { password: next } = parse(passwordBody, req.body);
      const user = await target(req);
      const updated = await User.findOneAndUpdate({ _id: user._id }, { passwordHash: await hashPassword(next), failedLogins: 0, lockedUntil: null, $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
      await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
      await recordActivity(req.user._id, `Set a new password for ${user.name}`);
      await recordActivity(user._id, "Password reset by the super admin");
      ok(res, { member: await staffView(updated) });
    }),
  );

  return router;
}
