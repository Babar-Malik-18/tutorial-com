import { readKey, writeKey } from "@/lib/storage/localStore";
import { passwordIssues } from "@/lib/validation";
import { ApiError } from "../errors";
import { SUSPENSIONS_KEY, suspensions } from "./finance";

/** Salary and removal records per staff member, kept in this browser (demo only). */
const STAFF_KEY = "tutorial-com:mock-staff";
const NONE = Object.freeze({});
const EMPTY = Object.freeze([]);
const DAY = 24 * 60 * 60 * 1000;

/**
 * Demo staff management for the Admin (mirrors /admin/staff): the Content Checkers, current and removed. There is no super
 * admin (owner's decision, 2026-12-13). Accounts added here are demo users that can sign in; a new name or email is applied
 * through the same per-user grants the Tutor approval uses.
 */
export function createStaffApi({ allUsers, usersKey, grantsKey, activity, listSubmissions, notify = () => {}, warningCount = () => ({ count: 0, stage: "none", warningSuspended: false }) }) {
  const records = () => readKey(STAFF_KEY, NONE);
  const setRecord = (id, patch) => writeKey(STAFF_KEY, { ...records(), [id]: { ...records()[id], ...patch } });
  const requireAdmin = (actor) => {
    if (!actor?.roles?.includes("admin")) throw new ApiError("FORBIDDEN", "Only administrators manage Content Checkers.");
  };
  const isStaff = (u) => !u.roles.includes("admin") && (u.roles.includes("checker") || Boolean(records()[u.id]?.removedAt));

  function view(u) {
    const record = records()[u.id] ?? NONE;
    const log = activity.list(u.id);
    const submissions = listSubmissions();
    const since = Date.now() - 30 * DAY;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      roles: u.roles,
      role: "checker",
      createdAt: record.createdAt ?? null,
      suspendedAt: suspensions()[u.id]?.suspendedAt ?? null,
      suspendReason: suspensions()[u.id]?.suspendReason ?? "",
      removedAt: record.removedAt ?? null,
      salaryMinor: record.salaryMinor ?? null,
      stats: {
        assigned: submissions.filter((s) => s.checkerId === u.id && s.status === "WithChecker").length,
        reviewed: submissions.filter((s) => s.checkerId === u.id && s.reviewedAt).length,
        actions30: log.filter((a) => Date.parse(a.at) >= since).length,
        lastActiveAt: log[0]?.at ?? null,
        warnings: warningCount(u.id).count,
        warningStage: warningCount(u.id).stage,
        warningSuspended: warningCount(u.id).warningSuspended,
      },
    };
  }

  const target = (id) => {
    const user = allUsers().find((u) => u.id === id);
    if (!user || !isStaff(user)) throw new ApiError("NOT_FOUND", "This Content Checker account no longer exists.");
    return user;
  };
  const grant = (id, patch) => {
    const grants = readKey(grantsKey, NONE);
    writeKey(grantsKey, { ...grants, [id]: { ...grants[id], ...patch } });
  };

  return {
    async list(actor) {
      requireAdmin(actor);
      return allUsers().filter(isStaff).map(view);
    },
    async activity(actor, id) {
      requireAdmin(actor);
      return activity.list(id) ?? EMPTY;
    },
    async create(actor, { name, email, password, salaryMinor = null }) {
      requireAdmin(actor);
      const errors = {};
      const cleanName = String(name ?? "").trim();
      const address = String(email ?? "").trim().toLowerCase();
      if (cleanName.length < 2) errors.name = "Enter the full name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) errors.email = "Enter a valid email address.";
      else if (allUsers().some((u) => u.email.toLowerCase() === address)) errors.email = "An account with this email already exists.";
      const issues = passwordIssues(password ?? "");
      if (issues.length) errors.password = `Password needs ${issues.join(", ")}.`;
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", errors);
      const user = { id: `u-staff-${Date.now().toString(36)}`, name: cleanName, email: address, roles: ["checker"], emailVerified: true };
      writeKey(usersKey, [...readKey(usersKey, EMPTY), user]);
      setRecord(user.id, { salaryMinor, createdAt: new Date().toISOString() });
      activity.record(actor.id, `Added Content Checker ${cleanName}`);
      activity.record(user.id, "Content Checker account created by an administrator");
      return view(allUsers().find((u) => u.id === user.id));
    },
    async update(actor, id, { name, salaryMinor, email }) {
      requireAdmin(actor);
      const user = target(id);
      const changes = [];
      if (email !== undefined && email.trim().toLowerCase() !== user.email) {
        const address = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", { email: "Enter a valid email address." });
        if (allUsers().some((u) => u.id !== id && u.email.toLowerCase() === address)) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", { email: "An account with this email already exists." });
        grant(id, { email: address });
        notify(id, { category: "account", title: "An administrator changed your sign-in email", body: `Sign in with ${address} from now on.` });
        changes.push("email");
      }
      if (name !== undefined && name.trim() !== user.name) {
        if (name.trim().length < 2) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", { name: "Enter the full name." });
        grant(id, { name: name.trim() });
        changes.push("name");
      }
      if (salaryMinor !== undefined && salaryMinor !== (records()[id]?.salaryMinor ?? null)) {
        setRecord(id, { salaryMinor });
        changes.push("salary");
      }
      if (changes.length) activity.record(actor.id, `Updated ${name?.trim() || user.name}: ${changes.join(", ")}`);
      return view(allUsers().find((u) => u.id === id));
    },
    async remove(actor, id, reason = "") {
      requireAdmin(actor);
      const user = target(id);
      if (String(reason).trim().length < 10) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", { reason: "Give a reason of at least 10 characters." });
      if (records()[id]?.removedAt) throw new ApiError("CONFLICT", "This person is already removed from staff.");
      const at = new Date().toISOString();
      setRecord(id, { removedAt: at });
      writeKey(SUSPENSIONS_KEY, { ...suspensions(), [id]: { suspendedAt: at, suspendReason: reason.trim() } });
      activity.record(actor.id, `Removed ${user.name} from staff: ${reason.trim()}`);
      return view(user);
    },
    async restore(actor, id) {
      requireAdmin(actor);
      const user = target(id);
      const active = warningCount(id).count;
      if (active >= 4) throw new ApiError("CONFLICT", `This Checker has ${active} active warnings. Remove at least one warning first.`);
      setRecord(id, { removedAt: null });
      const { [id]: _gone, ...rest } = suspensions();
      writeKey(SUSPENSIONS_KEY, rest);
      activity.record(actor.id, `Restored ${user.name} to staff`);
      return view(user);
    },
    async setPassword(actor, id, password) {
      requireAdmin(actor);
      const user = target(id);
      const issues = passwordIssues(password ?? "");
      if (issues.length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", { password: `Password needs ${issues.join(", ")}.` });
      activity.record(actor.id, `Set a new password for ${user.name}`);
      activity.record(id, "Password reset by an administrator");
      notify(id, { category: "account", title: "An administrator set a new password for you", body: "Use the new password the administrator gave you to sign in." });
      return view(user);
    },
  };
}
