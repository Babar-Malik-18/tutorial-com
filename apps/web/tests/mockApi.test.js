import { describe, expect, it } from "vitest";
import { learning, payments } from "@/lib/api/mock";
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
