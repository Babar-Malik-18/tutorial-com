import { Router } from "express";
import { User } from "../models/index.js";
import { authenticate, publicUser, requireRole } from "../lib/auth.js";
import { handler, ok, paginate } from "../lib/http.js";

/** Admin-only reads (M1-FE-4, K05/K06). Suspend and remove are not built: those actions are undefined. */
export function adminRouter({ config }) {
  const router = Router();
  router.use(authenticate(config), requireRole("admin"));
  router.get(
    "/users",
    handler(async (req, res) => {
      const { items, meta } = await paginate(User, {}, { createdAt: -1 }, req.query, { defaultLimit: 500 });
      ok(res, { users: items.map(publicUser) }, 200, meta);
    }),
  );
  return router;
}
