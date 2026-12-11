import { Router } from "express";
import { z } from "zod";
import { Setting } from "../models/index.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { handler, ok, parse } from "../lib/http.js";
import { recordActivity } from "../lib/notify.js";

/**
 * The monetization policy (K12, D18). Every signed-in user reads it (Tutors see their eligibility); only an Admin changes it. The
 * values are PROVISIONAL working assumptions: the revenue formula, view threshold and withdrawal rules are not approved yet
 * (TBD-01, TBD-03), so nothing here is a final policy, and no money moves because of it.
 */
export const PROVISIONAL_POLICY = Object.freeze({ thresholdViews: 5000, tutorShareBp: 7000, minWithdrawalMinor: 5000 });
const KEY = "monetization";

const policyBody = z.object({
  thresholdViews: z.number().int("Enter a whole number of views between 1 and 10,000,000.").min(1, "Enter a whole number of views between 1 and 10,000,000.").max(10_000_000, "Enter a whole number of views between 1 and 10,000,000."),
  tutorShareBp: z.number().int().min(0, "Enter a whole percentage between 0 and 100.").max(10_000, "Enter a whole percentage between 0 and 100.").refine((v) => v % 100 === 0, "Enter a whole percentage between 0 and 100."),
  minWithdrawalMinor: z.number().int("Enter an amount between $0.00 and $10,000.00.").min(0, "Enter an amount between $0.00 and $10,000.00.").max(1_000_000, "Enter an amount between $0.00 and $10,000.00."),
});

export async function readPolicy() {
  const row = await Setting.findOne({ key: KEY });
  return { ...PROVISIONAL_POLICY, ...(row?.value ?? {}) };
}

export function policyRouter({ config }) {
  const router = Router();
  const auth = authenticate(config);
  router.get("/policy/monetization", auth, handler(async (_req, res) => ok(res, await readPolicy())));
  router.put(
    "/policy/monetization",
    auth,
    requireRole("admin"),
    requireCsrf,
    handler(async (req, res) => {
      const value = parse(policyBody, req.body);
      await Setting.updateOne({ key: KEY }, { $set: { value, updatedBy: req.user._id } }, { upsert: true });
      await recordActivity(req.user._id, "Updated the monetization policy");
      ok(res, await readPolicy());
    }),
  );
  router.delete(
    "/policy/monetization",
    auth,
    requireRole("admin"),
    requireCsrf,
    handler(async (req, res) => {
      await Setting.deleteOne({ key: KEY });
      await recordActivity(req.user._id, "Restored the provisional monetization policy");
      ok(res, await readPolicy());
    }),
  );
  return router;
}
