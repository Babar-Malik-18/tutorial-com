import { readKey, writeKey } from "@/lib/storage/localStore";

/**
 * PROVISIONAL monetization settings. SRS Module 10 says the threshold, revenue-sharing
 * formula, fees and withdrawal rules are not finalized and must be approved first (TBD-01,
 * TBD-03). These values are working assumptions D5/D18, held in this ONE object so a
 * supervisor ruling is a one-place change. Nothing here is a final policy.
 */
export const PROVISIONAL_POLICY = Object.freeze({
  thresholdViews: 5000, // BR-15 example value
  tutorShareBp: 7000, // 70% tutor / 30% platform, in basis points
  minWithdrawalMinor: 5000, // $50, in cents
});

/**
 * The Admin may edit these three values (K12, SRS Table 2.1 "manage monetization policies", D18). The edited policy is kept in
 * this browser (mock/demo only) and replaces the provisional values everywhere. No formula options are offered: the revenue
 * formula itself is a supervisor decision (TBD-01).
 */
export const POLICY_KEY = "tutorial-com:monetization-policy";
export const getPolicy = () => readKey(POLICY_KEY, PROVISIONAL_POLICY);

export function validatePolicy({ thresholdViews, tutorSharePercent, minWithdrawalMinor } = {}) {
  const errors = {};
  if (!Number.isInteger(thresholdViews) || thresholdViews < 1 || thresholdViews > 10_000_000) errors.thresholdViews = "Enter a whole number of views between 1 and 10,000,000.";
  if (!Number.isInteger(tutorSharePercent) || tutorSharePercent < 0 || tutorSharePercent > 100) errors.tutorSharePercent = "Enter a whole percentage between 0 and 100.";
  if (!Number.isInteger(minWithdrawalMinor) || minWithdrawalMinor < 0 || minWithdrawalMinor > 1_000_000) errors.minWithdrawalMinor = "Enter an amount between $0.00 and $10,000.00.";
  return errors;
}

/** Saves the policy; invalid values are rejected and the previous policy stays. */
export function savePolicy(values) {
  const errors = validatePolicy(values);
  if (Object.keys(errors).length) return errors;
  writeKey(POLICY_KEY, { thresholdViews: values.thresholdViews, tutorShareBp: values.tutorSharePercent * 100, minWithdrawalMinor: values.minWithdrawalMinor });
  return {};
}

export const resetPolicy = () => writeKey(POLICY_KEY, null);

export const PROVISIONAL_NOTE = "Pending supervisor approval";
export const MOCK_NOTE = "Mock data only. No real payment, transfer or financial transaction takes place.";

/** Withdrawal statuses (M10-FE-8/9). "Approved" does not mean funds were sent (M10-FE-9). */
export const WITHDRAWAL_STATUSES = ["Pending", "Approved", "Rejected"];
/** Statuses that reserve part of the tutor's balance. A rejected request releases it. */
const RESERVING = new Set(["Pending", "Approved"]);

export const tutorShareOf = (amountMinor, policy = getPolicy()) => Math.floor((amountMinor * policy.tutorShareBp) / 10000);

/**
 * Earnings for one tutor (M10-FE-6/7). Only confirmed (Success) payments for the tutor's own
 * courses count. Returns `available: false` when the inputs are missing, so the UI shows
 * "unavailable" instead of a confirmed zero.
 */
export function computeEarnings({ payments, withdrawals, courses, policy = getPolicy() }) {
  if (!payments || !withdrawals || !courses) return { available: false };
  const own = new Set(courses.map((c) => c.id));
  const sales = payments
    .filter((p) => p.status === "Success" && own.has(p.courseId))
    .map((p) => ({ ...p, tutorShareMinor: tutorShareOf(p.amountMinor, policy) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const earnedMinor = sales.reduce((sum, s) => sum + s.tutorShareMinor, 0);
  const reservedMinor = withdrawals.filter((w) => RESERVING.has(w.status)).reduce((sum, w) => sum + w.amountMinor, 0);
  return { available: true, sales, earnedMinor, reservedMinor, availableMinor: Math.max(0, earnedMinor - reservedMinor) };
}

export const isEligible = (totalViews, policy = getPolicy()) => totalViews >= policy.thresholdViews;
