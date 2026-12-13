import { Router } from "express";
import { z } from "zod";
import { Session, User } from "../models/index.js";
import { authenticate, publicUser, requireCsrf, requireRole } from "../lib/auth.js";
import { ApiError } from "../lib/errors.js";
import { handler, ok, paginate, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";

/** What an Admin sees about an account: the public fields plus when it joined and whether it is suspended (K05, K06). */
const adminView = (u) => ({ ...publicUser(u), createdAt: u.createdAt?.toISOString?.() ?? null, suspendedAt: u.suspendedAt ? u.suspendedAt.toISOString() : null, suspendReason: u.suspendReason || "" });

const suspendBody = z.object({ reason: z.string().trim().min(5, "Give a reason of at least 5 characters.").max(300, "Keep the reason under 300 characters.") });
const idParam = z.object({ id: z.string().regex(/^[a-f0-9]{24}$/i, "Unknown account.") });

/**
 * Admin account management (M1-FE-4, K05–K07). Suspending ends every session at once and blocks sign-in until an Admin
 * reactivates the account; nothing is deleted. Administrator accounts cannot be suspended here, so no Admin can lock out
 * another (or themselves): staff accounts are managed by the platform owner on the server.
 */
export function adminRouter({ config }) {
  const router = Router();
  router.use(authenticate(config), requireRole("admin"));
  router.get(
    "/users",
    handler(async (req, res) => {
      const { items, meta } = await paginate(User, {}, { createdAt: -1 }, req.query, { defaultLimit: 500 });
      ok(res, { users: items.map(adminView) }, 200, meta);
    }),
  );

  const target = async (req) => {
    const { id } = parse(idParam, req.params);
    const user = await User.findById(id);
    if (!user) throw new ApiError(404, "NOT_FOUND", "This account no longer exists.");
    if (user.roles.includes("admin")) throw new ApiError(403, "FORBIDDEN", "Administrator accounts can't be suspended.");
    // A removed staff member is restored only by the super admin, at /admin/staff.
    // Content Checkers are hired, suspended and removed by the super admin; an Admin gives warnings instead (owner's decision, 2026-12-13).
    if (user.roles.includes("checker")) throw new ApiError(403, "FORBIDDEN", "Content Checkers are managed by the super admin. Give a warning from the Checkers page instead.");
    if (user.staffRemovedAt) throw new ApiError(403, "FORBIDDEN", "This staff member was removed by the super admin, who alone can restore them.");
    return user;
  };

  router.post(
    "/users/:id/suspend",
    requireCsrf,
    handler(async (req, res) => {
      const { reason } = parse(suspendBody, req.body);
      const user = await target(req);
      if (user.suspendedAt) throw new ApiError(409, "CONFLICT", "This account is already suspended.");
      const updated = await User.findOneAndUpdate({ _id: user._id }, { suspendedAt: new Date(), suspendReason: reason, $inc: { sessionVersion: 1 } }, { returnDocument: "after" });
      await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date(), revokedReason: "ended" });
      await recordActivity(user._id, "Account suspended by an administrator");
      await notify(user._id, { category: "account", title: "Your Tutorial.com account was suspended", body: reason, email: true });
      ok(res, { user: adminView(updated) });
    }),
  );

  router.post(
    "/users/:id/reactivate",
    requireCsrf,
    handler(async (req, res) => {
      const user = await target(req);
      if (!user.suspendedAt) throw new ApiError(409, "CONFLICT", "This account is not suspended.");
      const updated = await User.findOneAndUpdate({ _id: user._id }, { suspendedAt: null, suspendReason: "" }, { returnDocument: "after" });
      await recordActivity(user._id, "Account reactivated by an administrator");
      await notify(user._id, { category: "account", title: "Your Tutorial.com account was reactivated", body: "You can sign in again.", href: "/login", email: true });
      ok(res, { user: adminView(updated) });
    }),
  );
  return router;
}
