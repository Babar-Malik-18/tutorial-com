import { readKey, writeKey } from "@/lib/storage/localStore";
import { SAMPLE_PAYMENTS, SAMPLE_WITHDRAWALS } from "@/mocks/data/finance";
import { computeEarnings, getPolicy, isEligible } from "@/lib/monetization";
import { ApiError } from "../errors";

/**
 * Mock finance data: tutor withdrawals (M10-FE-8), Admin withdrawal decisions (M10-FE-9),
 * the Admin payments list (M10-FE-2) and the Admin users list (M1-FE-4). Mock only: no money
 * moves. Amounts follow the PROVISIONAL policy in lib/monetization.js. Role checks here mirror
 * what the real API must enforce on the server (Phase 5).
 */
export const WITHDRAWALS_KEY = "tutorial-com:mock-withdrawals";
/** Suspended demo accounts (K07): user id -> { suspendedAt, suspendReason }. */
export const SUSPENSIONS_KEY = "tutorial-com:mock-suspensions";
const NO_SUSPENSIONS = Object.freeze({});
export const suspensions = () => readKey(SUSPENSIONS_KEY, NO_SUSPENSIONS);
const EMPTY_LIST = Object.freeze([]);
const REFERENCE_MIN = 5;
const REFERENCE_MAX = 100;
const REASON_MIN = 10;

const wait = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
const hasRole = (user, role) => Boolean(user?.roles?.includes(role));

export function createFinanceApi({ allUsers, readPayments, listTutorCourses, adminIds, tutorUserId, notify, activity }) {
  // Snapshot caches so hooks get a stable reference until the underlying data changes.
  let paymentsCache = { sources: [], list: EMPTY_LIST };
  const mineCache = new Map();
  const readWithdrawals = () => readKey(WITHDRAWALS_KEY, SAMPLE_WITHDRAWALS);
  // The Admin list is read through useSyncExternalStore, so it must stay the same array until the users or suspensions change.
  let listed = { base: null, held: null, list: EMPTY_LIST };
  const usersWithSuspensions = () => {
    const base = allUsers();
    const held = suspensions();
    if (base !== listed.base || held !== listed.held) listed = { base, held, list: base.map((u) => (held[u.id] ? { ...u, ...held[u.id] } : u)) };
    return listed.list;
  };

  const payments = {
    /** All recorded transactions: this browser's sandbox checkouts plus labeled sample rows. Admin only (M10-FE-2). */
    listAll(actor) {
      if (!hasRole(actor, "admin")) return EMPTY_LIST;
      const sources = allUsers().map((u) => readPayments(u.id));
      if (sources.length !== paymentsCache.sources.length || sources.some((s, i) => s !== paymentsCache.sources[i])) {
        const real = allUsers().flatMap((u, i) => sources[i].payments.map((p) => ({ ...p, userId: u.id, buyerName: u.name })));
        paymentsCache = { sources, list: [...real, ...SAMPLE_PAYMENTS].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
      }
      return paymentsCache.list;
    },
    /** Confirmed and failed transactions on one tutor's courses, for their own earnings view (M10-FE-7). */
    listForTutor(tutorId) {
      const own = new Set(listTutorCourses(tutorId).map((c) => c.id));
      const all = payments.listAll({ roles: ["admin"] });
      const hit = mineCache.get(`p:${tutorId}`);
      if (hit && hit.all === all) return hit.value;
      const value = all.filter((p) => own.has(p.courseId));
      mineCache.set(`p:${tutorId}`, { all, value });
      return value;
    },
  };

  const withdrawals = {
    key: WITHDRAWALS_KEY,
    /** The tutor's own requests only (M10-FE-7/8). */
    listMine(tutorId) {
      if (!tutorId) return EMPTY_LIST;
      const all = readWithdrawals();
      const hit = mineCache.get(`w:${tutorId}`);
      if (hit && hit.all === all) return hit.value;
      const value = all.filter((w) => w.tutorId === tutorId).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
      mineCache.set(`w:${tutorId}`, { all, value });
      return value;
    },
    /** Every request, for the Admin queue (M10-FE-9). Other roles get nothing. */
    listAll(actor) {
      return hasRole(actor, "admin") ? readWithdrawals() : EMPTY_LIST;
    },
    /**
     * Tutor requests a withdrawal (M10-FE-8). The request gets a unique reference and a Pending
     * status. Requests that break the provisional balance or account rules are rejected and
     * nothing is saved, so the user never sees a false confirmation.
     */
    async request(user, { amountMinor, payoutReference }) {
      await wait();
      if (!hasRole(user, "tutor") || !user.tutorId) throw new ApiError("FORBIDDEN", "Only Tutors can request a withdrawal.");
      const errors = {};
      const reference = typeof payoutReference === "string" ? payoutReference.trim() : "";
      if (reference.length < REFERENCE_MIN || reference.length > REFERENCE_MAX) errors.payoutReference = `Enter a payout reference of ${REFERENCE_MIN} to ${REFERENCE_MAX} characters.`;
      const courses = listTutorCourses(user.tutorId);
      if (!isEligible(courses.reduce((sum, c) => sum + c.views, 0))) {
        throw new ApiError("NOT_ELIGIBLE", "Withdrawals open once you reach the monetization view threshold.");
      }
      const earnings = computeEarnings({ payments: payments.listForTutor(user.tutorId), withdrawals: withdrawals.listMine(user.tutorId), courses });
      if (!Number.isInteger(amountMinor) || amountMinor <= 0) errors.amount = "Enter a valid amount.";
      else if (amountMinor < getPolicy().minWithdrawalMinor) errors.amount = "The amount is below the minimum withdrawal.";
      else if (amountMinor > earnings.availableMinor) errors.amount = "The amount is more than your available balance.";
      if (Object.keys(errors).length) throw new ApiError("VALIDATION_ERROR", "Fix the highlighted fields.", errors);

      const all = readWithdrawals();
      let n = all.length + 1;
      while (all.some((w) => w.reference === `WD-${String(n).padStart(4, "0")}`)) n += 1;
      const request = {
        id: `wd-${Date.now().toString(36)}-${n}`,
        reference: `WD-${String(n).padStart(4, "0")}`,
        tutorId: user.tutorId,
        tutorName: user.name,
        amountMinor,
        currency: "USD",
        payoutReference: reference,
        status: "Pending",
        requestedAt: new Date().toISOString(),
        decidedAt: null,
        note: null,
      };
      try {
        writeKey(WITHDRAWALS_KEY, [request, ...all]);
      } catch {
        throw new ApiError("STORAGE_FAILED", "Your request could not be saved. Nothing was submitted; try again.");
      }
      activity.record(user.id, `Requested withdrawal ${request.reference}`);
      notify(adminIds(), { category: "account", title: `New withdrawal request ${request.reference}`, href: "/admin/withdrawals" });
      return request;
    },
    /**
     * Admin approves or rejects (M10-FE-9). A rejection needs a reason. "Approved" only records
     * the decision: it does not claim funds were sent, because no payout happens in this mock.
     */
    async decide(actor, requestId, { decision, note }) {
      await wait();
      if (!hasRole(actor, "admin")) throw new ApiError("FORBIDDEN", "Only an Administrator can decide withdrawal requests.");
      const all = readWithdrawals();
      const current = all.find((w) => w.id === requestId);
      if (!current) throw new ApiError("NOT_FOUND", "The withdrawal request could not be found.");
      if (current.status !== "Pending") throw new ApiError("INVALID_STATE", "This request has already been decided.");
      if (decision !== "Approve" && decision !== "Reject") throw new ApiError("VALIDATION_ERROR", "Choose a decision.");
      const reason = typeof note === "string" ? note.trim() : "";
      if (decision === "Reject" && reason.length < REASON_MIN) {
        throw new ApiError("VALIDATION_ERROR", `Give the Tutor a reason (at least ${REASON_MIN} characters).`, { note: `Give the Tutor a reason (at least ${REASON_MIN} characters).` });
      }
      const status = decision === "Approve" ? "Approved" : "Rejected";
      try {
        writeKey(WITHDRAWALS_KEY, all.map((w) => (w.id === requestId ? { ...w, status, decidedAt: new Date().toISOString(), note: reason || null } : w)));
      } catch {
        throw new ApiError("STORAGE_FAILED", "The decision could not be saved. The request keeps its last confirmed status.");
      }
      const userId = tutorUserId(current.tutorId);
      if (userId) {
        notify(userId, {
          category: "account",
          title: `Withdrawal ${current.reference} was ${status.toLowerCase()}`,
          body: decision === "Reject" ? reason : "This records the decision only. The payout is handled outside this demo.",
          href: "/studio/withdrawals",
        });
        activity.record(userId, `Withdrawal ${current.reference} ${status.toLowerCase()}`);
      }
    },
  };

  const users = {
    /** User list for Admins (M1-FE-4, K05), with each account's suspension (K07). */
    list: (actor) => (hasRole(actor, "admin") ? usersWithSuspensions() : EMPTY_LIST),
    async suspend(userId, reason) {
      const user = allUsers().find((u) => u.id === userId);
      if (!user) throw new ApiError("NOT_FOUND", "This account no longer exists.");
      if (user.roles.includes("admin")) throw new ApiError("FORBIDDEN", "Administrator accounts can't be suspended.");
      const text = String(reason ?? "").trim();
      if (text.length < 5 || text.length > 300) throw new ApiError("VALIDATION_ERROR", "Give a reason of 5 to 300 characters.", { reason: "Give a reason of 5 to 300 characters." });
      writeKey(SUSPENSIONS_KEY, { ...suspensions(), [userId]: { suspendedAt: new Date().toISOString(), suspendReason: text } });
    },
    async reactivate(userId) {
      const { [userId]: _gone, ...rest } = suspensions();
      writeKey(SUSPENSIONS_KEY, rest);
    },
  };

  return { payments, withdrawals, users };
}
