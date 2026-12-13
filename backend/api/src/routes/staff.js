import { Router } from "express";
import { z } from "zod";
import { Activity, Content, Session, User } from "../models/index.js";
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
  name: z.string().trim().min(2, "Enter the full name.").max(100, "Keep the name under 100 characters.").optional(),
  role: z.enum(STAFF_ROLES, "Choose Admin or Content Checker.").optional(),
  salaryMinor: salary.optional(),
});
const removeBody = z.object({ reason: z.string().trim().max(300, "Keep the reason under 300 characters.").optional() }).default({});
const passwordBody = z.object({ password });

const DAY = 24 * 60 * 60 * 1000;

function requireSuperAdmin(req, _res, next) {
  if (!req.user.superAdmin) return next(forbidden("Only the super admin can manage staff accounts."));
  next();
}

const roleOf = (u) => (u.superAdmin ? "superadmin" : u.roles.includes("admin") ? "admin" : "checker");
const iso = (d) => (d ? d.toISOString() : null);

/** One staff member as the super admin sees them, with what they have been doing. */
async function staffView(u) {
  const since = new Date(Date.now() - 30 * DAY);
  const [assigned, reviewed, actions30, lastAction, lastSession] = await Promise.all([
    Content.countDocuments({ checkerId: u._id, status: "WithChecker" }),
    Content.countDocuments({ checkerId: u._id, reviewedAt: { $ne: null } }),
    Activity.countDocuments({ userId: u._id, createdAt: { $gte: since } }),
    Activity.findOne({ userId: u._id }).sort({ createdAt: -1 }).select("createdAt"),
    Session.findOne({ userId: u._id }).sort({ updatedAt: -1 }).select("updatedAt"),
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
    stats: { assigned, reviewed, actions30, lastActiveAt: iso(last) },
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
      await user.save();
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
        { staffRemovedAt: now, suspendedAt: now, suspendReason: reason || "Removed from staff", $inc: { sessionVersion: 1 } },
        { returnDocument: "after" },
      );
      await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: now, revokedReason: "ended" });
      await recordActivity(req.user._id, `Removed ${user.name} from staff`);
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
