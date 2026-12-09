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

export const PROVISIONAL_NOTE = "Pending supervisor approval";
export const MOCK_NOTE = "Mock data only. No real payment, transfer or financial transaction takes place.";

/** Withdrawal statuses (M10-FE-8/9). "Approved" does not mean funds were sent (M10-FE-9). */
export const WITHDRAWAL_STATUSES = ["Pending", "Approved", "Rejected"];
/** Statuses that reserve part of the tutor's balance. A rejected request releases it. */
const RESERVING = new Set(["Pending", "Approved"]);

export const tutorShareOf = (amountMinor, policy = PROVISIONAL_POLICY) => Math.floor((amountMinor * policy.tutorShareBp) / 10000);

/**
 * Earnings for one tutor (M10-FE-6/7). Only confirmed (Success) payments for the tutor's own
 * courses count. Returns `available: false` when the inputs are missing, so the UI shows
 * "unavailable" instead of a confirmed zero.
 */
export function computeEarnings({ payments, withdrawals, courses, policy = PROVISIONAL_POLICY }) {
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

export const isEligible = (totalViews, policy = PROVISIONAL_POLICY) => totalViews >= policy.thresholdViews;
