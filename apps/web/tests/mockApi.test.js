import { describe, expect, it } from "vitest";
import { learning, payments, review } from "@/lib/api/mock";
import { readKey } from "@/lib/storage/localStore";

const state = (userId) => readKey(`tutorial-com:learning:${userId}`, { enrollments: {}, payments: [] });

describe("mock learning and payments", () => {
  it("enrols in a free course and tracks lesson completion", async () => {
    await learning.enroll("u1", "modern-javascript-deep-dive");
    expect(state("u1").enrollments["modern-javascript-deep-dive"]).toBeDefined();
    await learning.setLessonComplete("u1", "modern-javascript-deep-dive", "modern-javascript-deep-dive-s1-l1", true);
    expect(state("u1").enrollments["modern-javascript-deep-dive"].completedLessonIds).toContain("modern-javascript-deep-dive-s1-l1");
  });

  it("refuses free enrolment for a paid course", async () => {
    await expect(learning.enroll("u2", "complete-python-masterclass")).rejects.toMatchObject({ code: expect.any(String) });
  });

  it("enrols after a successful payment and stores only the last 4 digits", async () => {
    const payment = await payments.checkout({ userId: "u3", courseId: "complete-python-masterclass", cardNumber: "4242 4242 4242 4242" });
    expect(payment).toMatchObject({ status: "Success", last4: "4242", amountMinor: 2499, currency: "USD" });
    expect(JSON.stringify(state("u3"))).not.toContain("42424242");
    expect(state("u3").enrollments["complete-python-masterclass"]).toBeDefined();
  });

  it("does not enrol when the card is declined", async () => {
    await expect(payments.checkout({ userId: "u4", courseId: "complete-python-masterclass", cardNumber: "4000 0000 0000 0002" })).rejects.toMatchObject({
      code: "PAYMENT_DECLINED",
    });
    expect(state("u4").enrollments["complete-python-masterclass"]).toBeUndefined();
    expect(state("u4").payments[0].status).toBe("Failed");
  });
});

describe("mock content review workflow (M3-FE-2 to M3-FE-5, D3)", () => {
  const status = (id) => review.getSubmission(id).status;

  it("lets only the assigned checker record a complete recommendation", async () => {
    await expect(review.submitRecommendation("sub-103", "c-farah", { recommendation: "Approve", comments: "Looks accurate overall." })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.submitRecommendation("sub-103", "u-checker", { recommendation: "", comments: "Looks accurate overall." })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    expect(status("sub-103")).toBe("WithChecker");

    await review.submitRecommendation("sub-103", "u-checker", { recommendation: "Approve", comments: "  Looks accurate overall.  " });
    expect(review.getSubmission("sub-103")).toMatchObject({ status: "AwaitingAdmin", recommendation: "Approve", checkerComments: "Looks accurate overall." });
  });

  it("blocks publishing after a Reject recommendation but allows returning to the tutor", async () => {
    await expect(review.decide("sub-106", { decision: "Publish" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(status("sub-106")).toBe("AwaitingAdmin");
    await expect(review.decide("sub-106", { decision: "Return", note: "" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await review.decide("sub-106", { decision: "Return", note: "Please update the session fixation section." });
    expect(review.getSubmission("sub-106")).toMatchObject({ status: "Rejected", adminNote: "Please update the session fixation section." });
  });

  it("publishes after an Approve recommendation", async () => {
    await review.decide("sub-105", { decision: "Publish" });
    expect(status("sub-105")).toBe("Published");
    await expect(review.decide("sub-105", { decision: "Publish" })).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("reassigns to a different checker and clears the previous recommendation", async () => {
    await expect(review.decide("sub-106", { decision: "Reassign", checkerId: "u-checker" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await review.decide("sub-106", { decision: "Reassign", checkerId: "c-farah" });
    expect(review.getSubmission("sub-106")).toMatchObject({ status: "WithChecker", checkerId: "c-farah", recommendation: null });
  });

  it("forwards only newly submitted content", async () => {
    await expect(review.forwardToChecker("sub-104", "c-farah")).rejects.toMatchObject({ code: "INVALID_STATE" });
    await review.forwardToChecker("sub-101", "c-farah");
    expect(review.getSubmission("sub-101")).toMatchObject({ status: "WithChecker", checkerId: "c-farah" });
  });
});
