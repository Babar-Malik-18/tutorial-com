import { describe, expect, it } from "vitest";
import { askTutor, auth, learning, payments, preferences, review, subtitles, tutorApplications } from "@/lib/api/mock";
import { writeKey } from "@/lib/storage/localStore";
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

describe("mock tutor submissions (M3-FE-1, M3-FE-10)", () => {
  const video = { type: "Video", title: "Closures explained", description: "How closures capture variables in JavaScript.", categoryId: "javascript", file: { name: "a.mp4", sizeBytes: 10, mimeType: "video/mp4", storage: "mock" } };

  it("saves an incomplete draft that stays out of the review queue, then submits it", async () => {
    const draft = await review.saveSubmission("t-alan-smith", { type: "Video", title: "Work in progress" });
    expect(review.getSubmission(draft.id)).toMatchObject({ status: "Draft", submittedAt: null });
    await expect(review.saveSubmission("t-alan-smith", { ...video, id: draft.id }, { submit: true })).resolves.toMatchObject({ id: draft.id, status: "Submitted" });
    expect(review.listSubmissions().filter((s) => s.id === draft.id)).toHaveLength(1);
    expect(review.getSubmission(draft.id).submittedAt).toBeTruthy();
  });

  it("refuses to submit incomplete content and does not create a submission", async () => {
    const before = review.listSubmissions().length;
    await expect(review.saveSubmission("t-alan-smith", { ...video, file: null, title: "Valid title" }, { submit: true })).rejects.toMatchObject({ code: "VALIDATION_ERROR", details: { file: expect.any(String) } });
    expect(review.listSubmissions()).toHaveLength(before);
  });

  it("lets only the owner edit or delete a draft, and not submitted content", async () => {
    const draft = await review.saveSubmission("t-alan-smith", { type: "Video", title: "Mine only" });
    await expect(review.saveSubmission("t-sara-khan", { ...draft, title: "Hijack" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.deleteDraft("t-sara-khan", draft.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.deleteDraft("t-alan-smith", "sub-101")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await review.deleteDraft("t-alan-smith", draft.id);
    expect(review.getSubmission(draft.id)).toBeNull();
  });

  it("sends a submitted video through forward, review and publish", async () => {
    const sub = await review.saveSubmission("t-alan-smith", video, { submit: true });
    await review.forwardToChecker(sub.id, "u-checker");
    await review.submitRecommendation(sub.id, "u-checker", { recommendation: "Approve", comments: "Good and accurate." });
    await review.decide(sub.id, { decision: "Publish" });
    expect(review.getSubmission(sub.id).status).toBe("Published");
  });
});


describe("mock subtitles, language preference and AskTutor (M6, M7)", () => {
  const lesson = { id: "l1", title: "Variables" };

  it("returns sample tracks in all five languages with right-to-left Urdu, and rejects others", () => {
    expect(subtitles.listLanguages().map((l) => l.code)).toEqual(["en", "ur", "hi", "bn", "zh"]);
    const ur = subtitles.getTrack("ur", 600);
    expect(ur.language.dir).toBe("rtl");
    expect(ur.cues).toHaveLength(6);
    expect(ur.cues[1].start).toBe(100);
    expect(() => subtitles.getTrack("fr", 600)).toThrow(/not supported/);
  });

  it("saves a supported language preference and rejects unsupported codes", () => {
    preferences.setLanguage("u1", "hi");
    expect(readKey(preferences.languageKey("u1"), "en")).toBe("hi");
    expect(() => preferences.setLanguage("u1", "xx")).toThrow();
    expect(readKey(preferences.languageKey("u1"), "en")).toBe("hi");
  });

  it("keeps per-lesson chat history, rates replies and rejects bad input", async () => {
    await expect(askTutor.ask("u1", lesson, { question: "   " })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(askTutor.ask("u1", lesson, { question: "x".repeat(501) })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await askTutor.ask("u1", lesson, { question: "What is it?", phrase: "A variable stores a value" });
    const history = askTutor.getHistory("u1", "l1");
    expect(history.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(history[0].phrase).toBe("A variable stores a value");
    askTutor.rate("u1", "l1", history[1].id, "helpful");
    expect(askTutor.getHistory("u1", "l1")[1].rating).toBe("helpful");
    expect(() => askTutor.rate("u1", "l1", history[1].id, "five-stars")).toThrow();
    expect(() => askTutor.rate("u1", "l1", history[0].id, "helpful")).toThrow();
    expect(askTutor.getHistory("u2", "l1")).toHaveLength(0);
  });
});

describe("mock account verification and password reset (M1-FE-1/3/6)", () => {
  const signup = (email = "new@example.com") => auth.signup({ name: "New Student", email });
  const lastMail = (email, kind) => auth.listDevMessages(email).find((m) => m.kind === kind);

  it("creates an unverified account that cannot sign in until the code is verified", async () => {
    const user = await signup();
    expect(user.emailVerified).toBe(false);
    await expect(auth.login({ email: "new@example.com" })).rejects.toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    await expect(signup()).rejects.toMatchObject({ code: "EMAIL_TAKEN" });
    const { code } = lastMail("new@example.com", "verify");
    expect(code).toMatch(/^\d{6}$/);
    await expect(auth.verifyEmail("new@example.com", code === "000000" ? "111111" : "000000")).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    await expect(auth.verifyEmail("new@example.com", code)).resolves.toMatchObject({ emailVerified: true });
    await expect(auth.login({ email: "new@example.com" })).resolves.toMatchObject({ id: user.id });
    await expect(auth.verifyEmail("new@example.com", code)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
  });

  it("stores verification codes only as hashes", async () => {
    await signup();
    const { code } = lastMail("new@example.com", "verify");
    expect(localStorage.getItem("tutorial-com:mock-tokens")).not.toContain(code);
  });

  it("invalidates a code after five wrong attempts, and a resend replaces the old code", async () => {
    await signup();
    const first = lastMail("new@example.com", "verify").code;
    const wrong = first === "123456" ? "654321" : "123456";
    for (let i = 0; i < 5; i++) await expect(auth.verifyEmail("new@example.com", wrong)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    await expect(auth.verifyEmail("new@example.com", first)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    await auth.resendVerification("new@example.com");
    const second = auth.listDevMessages("new@example.com").find((m) => m.kind === "verify").code;
    await expect(auth.verifyEmail("new@example.com", second)).resolves.toMatchObject({ emailVerified: true });
  });

  it("rejects an expired verification code", async () => {
    await signup();
    const { code } = lastMail("new@example.com", "verify");
    const tokens = JSON.parse(localStorage.getItem("tutorial-com:mock-tokens"));
    writeKey("tutorial-com:mock-tokens", tokens.map((t) => ({ ...t, expiresAt: Date.now() - 1 })));
    await expect(auth.verifyEmail("new@example.com", code)).rejects.toMatchObject({ code: "TOKEN_EXPIRED" });
  });

  it("answers password-reset requests identically for known and unknown emails", async () => {
    await expect(auth.requestPasswordReset("nobody@example.com")).resolves.toBeUndefined();
    await expect(auth.requestPasswordReset("student@demo.tutorial.com")).resolves.toBeUndefined();
    expect(lastMail("nobody@example.com", "reset")).toBeUndefined();
    expect(lastMail("student@demo.tutorial.com", "reset").token).toHaveLength(64);
  });

  it("accepts a reset token once, enforces password rules and rejects bad or expired tokens", async () => {
    await auth.requestPasswordReset("student@demo.tutorial.com");
    const { token } = lastMail("student@demo.tutorial.com", "reset");
    expect(await auth.checkResetToken(token)).toBe(true);
    expect(await auth.checkResetToken("0".repeat(64))).toBe(false);
    await expect(auth.resetPassword(token, "short")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(await auth.checkResetToken(token)).toBe(true);
    await expect(auth.resetPassword(token, "Password1")).resolves.toBeUndefined();
    expect(await auth.checkResetToken(token)).toBe(false);
    await expect(auth.resetPassword(token, "Password2")).rejects.toMatchObject({ code: "TOKEN_INVALID" });

    await auth.requestPasswordReset("student@demo.tutorial.com");
    const second = lastMail("student@demo.tutorial.com", "reset").token;
    writeKey("tutorial-com:mock-tokens", JSON.parse(localStorage.getItem("tutorial-com:mock-tokens")).map((t) => ({ ...t, expiresAt: Date.now() - 1 })));
    await expect(auth.resetPassword(second, "Password3")).rejects.toMatchObject({ code: "TOKEN_EXPIRED" });
  });
});

describe("mock Tutor application workflow (D4)", () => {
  const student = { id: "u-student", name: "Demo Student", email: "student@demo.tutorial.com", roles: ["student"] };
  const input = { bio: "I have taught Python to undergraduates for five years.", languages: ["python"], qualifications: "MSc Computer Science, 5 years teaching", sampleUrl: "https://example.com/demo" };

  it("validates the application and blocks duplicates and existing tutors", async () => {
    await expect(tutorApplications.submit(student, { ...input, bio: "short" })).rejects.toMatchObject({ code: "VALIDATION_ERROR", details: { bio: expect.any(String) } });
    await expect(tutorApplications.submit(student, { ...input, sampleUrl: "javascript:alert(1)" })).rejects.toMatchObject({ details: { sampleUrl: expect.any(String) } });
    await expect(tutorApplications.submit({ ...student, roles: ["student", "tutor"] }, input)).rejects.toMatchObject({ code: "INVALID_STATE" });
    await tutorApplications.submit(student, input);
    expect(tutorApplications.getMine("u-student")).toMatchObject({ status: "Pending" });
    await expect(tutorApplications.submit(student, input)).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("grants the Tutor role beside Student on approval", async () => {
    const app = await tutorApplications.submit(student, input);
    await tutorApplications.decide(app.id, { decision: "Approve" });
    expect(auth.findUser("u-student")).toMatchObject({ roles: ["student", "tutor"], tutorId: "t-u-student" });
    await expect(tutorApplications.decide(app.id, { decision: "Reject", note: "Changed my mind later." })).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("requires a reason to reject and lets the applicant reapply", async () => {
    const app = await tutorApplications.submit(student, input);
    await expect(tutorApplications.decide(app.id, { decision: "Reject", note: "no" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await tutorApplications.decide(app.id, { decision: "Reject", note: "Please add teaching samples." });
    expect(auth.findUser("u-student").roles).toEqual(["student"]);
    expect(tutorApplications.getMine("u-student")).toMatchObject({ status: "Rejected", note: "Please add teaching samples." });
    await expect(tutorApplications.submit(student, input)).resolves.toMatchObject({ status: "Pending" });
  });
});
