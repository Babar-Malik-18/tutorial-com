import { beforeEach, describe, expect, it } from "vitest";
import { payments, users, withdrawals } from "@/lib/api/mock";
import { PROVISIONAL_POLICY, computeEarnings, isEligible, tutorShareOf } from "@/lib/monetization";
import { catalog } from "@/lib/api/mock";

const tutor = { id: "u-tutor", name: "Dr. Alan Smith", email: "t@x", roles: ["student", "tutor"], tutorId: "t-alan-smith" };
const lowViewsTutor = { id: "u-new", name: "New Tutor", email: "n@x", roles: ["student", "tutor"], tutorId: "t-nobody" };
const student = { id: "u-student", name: "Demo Student", email: "s@x", roles: ["student"] };
const admin = { id: "u-admin", name: "Admin", email: "a@x", roles: ["admin"] };

beforeEach(() => window.localStorage.clear());

describe("provisional policy and earnings (M10-FE-6/7)", () => {
  it("keeps the assumed values in one object", () => {
    expect(PROVISIONAL_POLICY).toMatchObject({ thresholdViews: 5000, tutorShareBp: 7000, minWithdrawalMinor: 5000 });
    expect(tutorShareOf(2499)).toBe(1749);
    expect(isEligible(4999)).toBe(false);
    expect(isEligible(5000)).toBe(true);
  });

  it("reports unavailable, not zero, when inputs are missing", () => {
    expect(computeEarnings({ payments: undefined, withdrawals: [], courses: [] })).toEqual({ available: false });
  });

  it("counts only confirmed payments on the tutor's own courses and reserves pending requests", () => {
    const own = [{ id: "c1" }];
    const pay = [
      { id: "1", courseId: "c1", amountMinor: 1000, status: "Success", createdAt: "2026-01-01" },
      { id: "2", courseId: "c1", amountMinor: 1000, status: "Failed", createdAt: "2026-01-02" },
      { id: "3", courseId: "other", amountMinor: 9999, status: "Success", createdAt: "2026-01-03" },
    ];
    const e = computeEarnings({ payments: pay, withdrawals: [{ status: "Pending", amountMinor: 300 }, { status: "Rejected", amountMinor: 200 }], courses: own });
    expect(e).toMatchObject({ earnedMinor: 700, reservedMinor: 300, availableMinor: 400 });
  });

  it("limits a tutor's payment history to their own courses", () => {
    const own = new Set(catalog.listByTutor("t-alan-smith").map((c) => c.id));
    const list = payments.listForTutor("t-alan-smith");
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => own.has(p.courseId))).toBe(true);
  });
});

describe("tutor withdrawal requests (M10-FE-8)", () => {
  it("creates a Pending request with a unique reference", async () => {
    const a = await withdrawals.request(tutor, { amountMinor: 5000, payoutReference: "Demo account" });
    const b = await withdrawals.request(tutor, { amountMinor: 5000, payoutReference: "Demo account" });
    expect(a).toMatchObject({ status: "Pending", tutorId: "t-alan-smith" });
    expect(a.reference).not.toBe(b.reference);
    expect(withdrawals.listMine("t-alan-smith")).toHaveLength(2);
    expect(withdrawals.listMine("t-sara-khan").every((w) => w.tutorId === "t-sara-khan")).toBe(true);
  });

  it("rejects amounts below the minimum or above the balance and saves nothing", async () => {
    await expect(withdrawals.request(tutor, { amountMinor: 4999, payoutReference: "Demo account" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(withdrawals.request(tutor, { amountMinor: 99999999, payoutReference: "Demo account" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(withdrawals.request(tutor, { amountMinor: 5000, payoutReference: "x" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(withdrawals.listMine("t-alan-smith")).toHaveLength(0);
  });

  it("refuses non-tutors and tutors below the view threshold", async () => {
    await expect(withdrawals.request(student, { amountMinor: 5000, payoutReference: "Demo account" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(withdrawals.request(lowViewsTutor, { amountMinor: 5000, payoutReference: "Demo account" })).rejects.toMatchObject({ code: "NOT_ELIGIBLE" });
  });
});

describe("Admin finance access and decisions (M10-FE-9, M10-FE-2, M1-FE-4)", () => {
  it("shows the lists to Admins only", () => {
    expect(withdrawals.listAll(admin).length).toBeGreaterThan(0);
    expect(withdrawals.listAll(tutor)).toHaveLength(0);
    expect(payments.listAll(admin).length).toBeGreaterThan(0);
    expect(payments.listAll(student)).toHaveLength(0);
    expect(users.list(admin).length).toBeGreaterThan(0);
    expect(users.list(tutor)).toHaveLength(0);
  });

  it("approves or rejects a pending request once, and rejection needs a reason", async () => {
    const req = withdrawals.listAll(admin).find((w) => w.status === "Pending");
    await expect(withdrawals.decide(tutor, req.id, { decision: "Approve" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(withdrawals.decide(admin, req.id, { decision: "Reject", note: "no" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(withdrawals.listAll(admin).find((w) => w.id === req.id).status).toBe("Pending");
    await withdrawals.decide(admin, req.id, { decision: "Approve" });
    expect(withdrawals.listAll(admin).find((w) => w.id === req.id)).toMatchObject({ status: "Approved" });
    await expect(withdrawals.decide(admin, req.id, { decision: "Reject", note: "Changed my mind later" })).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("releases a rejected request's amount back to the balance", async () => {
    const before = computeEarnings({ payments: payments.listForTutor("t-alan-smith"), withdrawals: withdrawals.listMine("t-alan-smith"), courses: catalog.listByTutor("t-alan-smith") });
    const req = await withdrawals.request(tutor, { amountMinor: 5000, payoutReference: "Demo account" });
    await withdrawals.decide(admin, req.id, { decision: "Reject", note: "Payout reference unclear." });
    const after = computeEarnings({ payments: payments.listForTutor("t-alan-smith"), withdrawals: withdrawals.listMine("t-alan-smith"), courses: catalog.listByTutor("t-alan-smith") });
    expect(after.availableMinor).toBe(before.availableMinor);
  });
});
