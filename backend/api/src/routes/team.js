import { Router } from "express";
import { z } from "zod";
import { Content, StaffRequest, User, Warning } from "../models/index.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { handler, ok, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { CHECKER_LIMIT, WARNING_LIMIT, activeWarnings, checkerLoads, isManagedStaff, superAdminIds } from "../lib/staff.js";
import { requestView, warningView } from "./staff.js";

/**
 * Staff teamwork (owner's decisions, 2026-12-13):
 * - Admins see every Content Checker's workload (at most CHECKER_LIMIT items each) and give warnings with a reason. Checkers
 *   see their own warnings. At WARNING_LIMIT active warnings the super admin is asked to decide (keep and clear, or remove).
 * - Admins and Checkers can't change their own password or email: they send a request to the super admin. Admins also
 *   request more Checkers this way; hiring is the super admin's.
 */
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown account.") });
const warningBody = z.object({ reason: z.string().trim().min(10, "Give a reason of at least 10 characters.").max(1000, "Keep the reason under 1000 characters.") });
const requestBody = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("password"), message: z.string().trim().min(10, "Explain why you need a new password (at least 10 characters).").max(1000) }),
  z.object({ kind: z.literal("email"), newEmail: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254), message: z.string().trim().min(10, "Explain why the email should change (at least 10 characters).").max(1000) }),
  z.object({ kind: z.literal("checkers"), count: z.number().int().min(1, "Ask for at least 1 Checker.").max(20, "Ask for 20 or fewer at a time."), message: z.string().trim().min(10, "Explain why more Checkers are needed (at least 10 characters).").max(1000) }),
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
        checkerLoads(ids),
        activeWarnings(ids),
        Content.aggregate([{ $match: { checkerId: { $in: ids }, reviewedAt: { $ne: null } } }, { $group: { _id: "$checkerId", n: { $sum: 1 } } }]).then((rows) => new Map(rows.map((r) => [String(r._id), r.n]))),
      ]);
      ok(res, {
        limit: CHECKER_LIMIT,
        warningLimit: WARNING_LIMIT,
        items: checkers.map((c) => {
          const id = String(c._id);
          const load = loads.get(id) ?? 0;
          return { id, name: c.name, email: c.email, load, available: !c.suspendedAt && load < CHECKER_LIMIT, suspended: Boolean(c.suspendedAt), warnings: warnings.get(id) ?? 0, reviewed: reviewed.get(id) ?? 0 };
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
      await Warning.create({ checkerId: checker._id, adminId: req.user._id, adminName: req.user.name, reason });
      const active = await Warning.countDocuments({ checkerId: checker._id, clearedAt: null });
      await notify(checker._id, { category: "account", title: "You received a warning from an administrator", body: reason, href: "/checker", email: true });
      await recordActivity(req.user._id, `Warned ${checker.name}: ${reason}`);
      if (active >= WARNING_LIMIT) {
        await notify(await superAdminIds(), { category: "account", title: `${checker.name} has ${active} warnings: decide whether to keep them`, body: reason, href: "/admin/staff", email: true });
      }
      ok(res, { warnings: active, needsDecision: active >= WARNING_LIMIT }, 201);
    }),
  );

  /** A Checker's own warnings, with the reasons and whether the super admin cleared them. */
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
      if (!isManagedStaff(req.user)) throw forbidden("Only Admins and Content Checkers send requests to the super admin.");
      const rows = await StaffRequest.find({ fromId: req.user._id }).sort({ createdAt: -1 }).limit(50);
      ok(res, { items: rows.map((r) => requestView(r, req.user)) });
    }),
  );

  router.post(
    "/team/requests",
    requireCsrf,
    handler(async (req, res) => {
      if (!isManagedStaff(req.user)) throw forbidden("Only Admins and Content Checkers send requests to the super admin.");
      const input = parse(requestBody, req.body);
      if (input.kind === "checkers" && !req.user.roles.includes("admin")) throw forbidden("Only Admins can ask for more Content Checkers.");
      if (await StaffRequest.exists({ fromId: req.user._id, kind: input.kind, status: "Pending" })) throw new ApiError(409, "CONFLICT", "You already have a request like this waiting. The super admin will answer it soon.");
      const made = await StaffRequest.create({ fromId: req.user._id, kind: input.kind, message: input.message, newEmail: input.newEmail ?? null, count: input.count ?? null });
      const what = input.kind === "checkers" ? `${input.count} more Content Checker${input.count === 1 ? "" : "s"}` : `a new ${input.kind}`;
      await notify(await superAdminIds(), { category: "account", title: `${req.user.name} asks for ${what}`, body: input.message, href: "/admin/staff", email: true });
      await recordActivity(req.user._id, `Asked the super admin for ${what}`);
      ok(res, { request: requestView(made, req.user) }, 201);
    }),
  );

  return router;
}
