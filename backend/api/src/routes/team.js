import { Router } from "express";
import { z } from "zod";
import { Content, StaffRequest, User, Warning } from "../models/index.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { CHECKER_LIMIT, WARNING_LIMIT, activeWarnings, adminIdList, checkerWork, isManagedStaff, noWarnings, suspendForWarnings, warningStage, workView } from "../lib/staff.js";
import { requestView, warningView } from "./staff.js";

/**
 * Staff teamwork (owner's decisions, 2026-12-13; there is no super admin):
 * - Admins see every Content Checker's workload (at most CHECKER_LIMIT items each) and give warnings with a reason, one
 *   point each: 1 active is a Warning, 2 a Critical warning, 3 a Serious warning, and the 4th suspends the Checker.
 *   Checkers see their own warnings.
 * - Checkers can't change their own password or email: they send a request to the Admin, who changes it on the Staff page.
 */
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown account.") });
const warningBody = z.object({ reason: z.string().trim().min(10, "Give a reason of at least 10 characters.").max(1000, "Keep the reason under 1000 characters.") });
const requestBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("password"), message: z.string().trim().min(10, "Explain why you need a new password (at least 10 characters).").max(1000) }),
  z.object({ kind: z.literal("email"), newEmail: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254), message: z.string().trim().min(10, "Explain why the email should change (at least 10 characters).").max(1000) }),
]);

export function teamRouter({ config }) {
  const router = Router();
  router.use("/team", authenticate(config));
  const adminOnly = requireRole("admin");

  /** The Checkers an Admin works with: their current load against the limit, reviews done and active warnings. */
  router.get(
    "/team/checkers",
    adminOnly,
    handler(async (_req, res) => {
      const checkers = await User.find({ roles: "checker", staffRemovedAt: null }).sort({ name: 1 });
      const ids = checkers.map((c) => c._id);
      const [loads, warnings, reviewed] = await Promise.all([
        checkerWork(ids),
        activeWarnings(ids),
        Content.aggregate([{ $match: { checkerId: { $in: ids }, reviewedAt: { $ne: null } } }, { $group: { _id: "$checkerId", n: { $sum: 1 } } }]).then((rows) => new Map(rows.map((r) => [String(r._id), r.n]))),
      ]);
      ok(res, {
        limit: CHECKER_LIMIT,
        warningLimit: WARNING_LIMIT,
        items: checkers.map((c) => {
          const id = String(c._id);
          const work = workView(loads.get(id));
          const w = warnings.get(id) ?? noWarnings;
          return { id, name: c.name, email: c.email, ...work, available: !c.suspendedAt && work.load < CHECKER_LIMIT, suspended: Boolean(c.suspendedAt), warnings: w.count, warningStage: w.stage, reviewed: reviewed.get(id) ?? 0 };
        }),
      });
    }),
  );

  router.get(
    "/team/checkers/:id/warnings",
    adminOnly,
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      ok(res, { items: (await Warning.find({ checkerId: id }).sort({ createdAt: -1 })).map(warningView) });
    }),
  );

  router.post(
    "/team/checkers/:id/warnings",
    adminOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { id } = parse(idParam, req.params);
      const { reason } = parse(warningBody, req.body);
      const checker = await User.findOne({ _id: id, roles: "checker", staffRemovedAt: null });
      if (!checker) throw new ApiError(404, "NOT_FOUND", "This Content Checker no longer exists.");
      const before = (await activeWarnings([checker._id])).get(String(checker._id))?.count ?? 0;
      if (before >= WARNING_LIMIT) throw new ApiError(409, "CONFLICT", "This Checker is already suspended for warnings. Remove a warning or decide on the Staff page.");
      const count = before + 1;
      const stage = warningStage(count);
      await Warning.create({ checkerId: checker._id, adminId: req.user._id, adminName: req.user.name, level: stage, reason });
      const label = { warning: "a warning", critical: "a critical warning (2nd)", serious: "a serious warning (3rd)", suspended: "a 4th warning and your account is suspended" }[stage];
      await recordActivity(req.user._id, `Gave ${checker.name} ${label}: ${reason}`);
      if (stage === "suspended") {
        await suspendForWarnings(checker);
        await notify(checker._id, { category: "account", title: "Your account is suspended after 4 warnings", body: reason, email: true });
        await notify(await adminIdList(), { category: "account", title: `${checker.name} was suspended after ${WARNING_LIMIT} warnings`, body: "Their reviews went back to Submitted. Remove a warning to lift the suspension, or remove them from staff.", href: `/admin/staff?member=${checker._id}`, email: true });
      } else {
        await notify(checker._id, { category: "account", title: `You received ${label} from an administrator`, body: reason, href: "/checker", email: true });
      }
      ok(res, { warnings: count, warningStage: stage, suspended: stage === "suspended" }, 201);
    }),
  );

  /** A Checker's own warnings, with the levels, the reasons and whether an Admin cleared them. */
  router.get(
    "/team/warnings/mine",
    handler(async (req, res) => {
      if (!req.user.roles.includes("checker")) throw forbidden("Only Content Checkers have warnings.");
      ok(res, { limit: WARNING_LIMIT, items: (await Warning.find({ checkerId: req.user._id }).sort({ createdAt: -1 })).map(warningView) });
    }),
  );

  router.get(
    "/team/requests/mine",
    handler(async (req, res) => {
      if (!isManagedStaff(req.user)) throw forbidden("Only Content Checkers send requests to the administrator.");
      const rows = await StaffRequest.find({ fromId: req.user._id }).sort({ createdAt: -1 }).limit(50);
      ok(res, { items: rows.map((r) => requestView(r, req.user)) });
    }),
  );

  router.post(
    "/team/requests",
    requireCsrf,
    handler(async (req, res) => {
      if (!isManagedStaff(req.user)) throw forbidden("Only Content Checkers send requests to the administrator.");
      const input = parse(requestBody, req.body);
      if (await StaffRequest.exists({ fromId: req.user._id, kind: input.kind, status: "Pending" })) throw new ApiError(409, "CONFLICT", "You already have a request like this waiting. The administrator will answer it soon.");
      const made = await StaffRequest.create({ fromId: req.user._id, kind: input.kind, message: input.message, newEmail: input.newEmail ?? null });
      const what = `a new ${input.kind}`;
      await notify(await adminIdList(), { category: "account", title: `${req.user.name} asks for ${what}`, body: input.message, href: "/admin/staff?section=requests", email: true });
      await recordActivity(req.user._id, `Asked the administrator for ${what}`);
      ok(res, { request: requestView(made, req.user) }, 201);
    }),
  );

  return router;
}
