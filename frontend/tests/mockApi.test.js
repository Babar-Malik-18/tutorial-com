import { describe, expect, it } from "vitest";
import { activity, askTutor, auth, catalog, learning, notifications, payments, preferences, profiles, review, settings, subtitles, tutorApplications } from "@/lib/api/mock";
import { relatedVideos } from "@/components/watch/UpNext";
import { writeKey } from "@/lib/storage/localStore";
import { readKey } from "@/lib/storage/localStore";
import { TUTOR_CRITERIA_IDS } from "@/lib/tutorCriteria";

const state = (userId) => readKey(`tutorial-com:learning:${userId}`, { enrollments: {}, payments: [] });

describe("mock learning and payments", () => {
  it("enrolls in a free course and tracks lesson completion", async () => {
    await learning.enroll("u1", "modern-javascript-deep-dive");
    expect(state("u1").enrollments["modern-javascript-deep-dive"]).toBeDefined();
    await learning.setLessonComplete("u1", "modern-javascript-deep-dive", "modern-javascript-deep-dive-s1-l1", true);
    expect(state("u1").enrollments["modern-javascript-deep-dive"].completedLessonIds).toContain("modern-javascript-deep-dive-s1-l1");
  });

  it("refuses free enrollment for a paid course", async () => {
    await expect(learning.enroll("u2", "complete-python-masterclass")).rejects.toMatchObject({ code: expect.any(String) });
  });

  it("enrolls after a successful payment and stores only the last 4 digits", async () => {
    const payment = await payments.checkout({ userId: "u3", courseId: "complete-python-masterclass", cardNumber: "4242 4242 4242 4242" });
    expect(payment).toMatchObject({ status: "Success", last4: "4242", amountMinor: 2499, currency: "USD" });
    expect(JSON.stringify(state("u3"))).not.toContain("42424242");
    expect(state("u3").enrollments["complete-python-masterclass"]).toBeDefined();
  });

  it("does not enroll when the card is declined", async () => {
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

  it("declines content after a Reject recommendation, with a note", async () => {
    expect(status("sub-106")).toBe("AwaitingAdmin");
    await expect(review.decide("sub-106", { decision: "Return", note: "short" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await review.decide("sub-106", { decision: "Return", note: "Please update the session fixation section." });
    expect(review.getSubmission("sub-106")).toMatchObject({ status: "Rejected", adminNote: "Please update the session fixation section." });
  });

  it("declines with the Checker's remarks when the Admin writes no message (2026-12-13)", async () => {
    await review.decide("sub-106", { decision: "Return", note: "" });
    expect(review.getSubmission("sub-106")).toMatchObject({ status: "Rejected", adminNote: "Session fixation advice is outdated; audio is unclear between 04:10 and 06:30." });
  });

  it("lets the admin decide directly, without a checker or against a Reject (D3 as revised 2026-12-12)", async () => {
    await review.decide("sub-106", { decision: "Publish" });
    expect(review.getSubmission("sub-106")).toMatchObject({ status: "Published", directDecision: true });
    const fresh = review.listSubmissions().find((s) => s.status === "Submitted");
    await review.decide(fresh.id, { decision: "Return", note: "Please add a short introduction first." });
    expect(review.getSubmission(fresh.id)).toMatchObject({ status: "Rejected", directDecision: true });
  });

  it("publishes after an Approve recommendation", async () => {
    await review.decide("sub-105", { decision: "Publish" });
    expect(status("sub-105")).toBe("Published");
    await expect(review.decide("sub-105", { decision: "Publish" })).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("reassigns to a checker, the same one included, and clears the previous recommendation", async () => {
    await expect(review.decide("sub-106", { decision: "Reassign", checkerId: "nobody" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await review.decide("sub-106", { decision: "Reassign", checkerId: "c-farah" });
    expect(review.getSubmission("sub-106")).toMatchObject({ status: "WithChecker", checkerId: "c-farah", recommendation: null });
  });

  it("edits published content through a review, then applies it in place (M3-FE-8)", async () => {
    await expect(review.revise("t-wei-zhang", "sub-107")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.revise("t-ananya-rao", "sub-106")).rejects.toMatchObject({ code: "INVALID_STATE" });
    const copy = await review.revise("t-alan-smith", "sub-107");
    expect(copy).toMatchObject({ status: "Draft", revisionOf: "sub-107" });
    expect((await review.revise("t-alan-smith", "sub-107")).id).toBe(copy.id);
    const sections = [{ id: "s1", title: "Basics", lessons: [{ id: "l1", title: "DataFrames" }] }];
    await review.saveSubmission("t-alan-smith", { ...copy, title: "Pandas for Data Analysis", level: "Beginner", priceMinor: 0, sections }, { submit: true });
    expect(status("sub-107")).toBe("Published");
    await review.forwardToChecker(copy.id, "c-farah");
    await review.submitRecommendation(copy.id, "c-farah", { recommendation: "Approve", comments: "The new title reads well." });
    await review.decide(copy.id, { decision: "Publish" });
    expect(review.getSubmission("sub-107")).toMatchObject({ status: "Published", title: "Pandas for Data Analysis" });
    expect(review.getSubmission(copy.id)).toBeFalsy();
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
    // The Admin's checklist is optional (owner's request, 2026-12-28): some, all or no criteria may be ticked.
    await tutorApplications.decide(app.id, { decision: "Approve", criteriaMet: [...TUTOR_CRITERIA_IDS.slice(1), "made-up"] });
    expect(tutorApplications.getMine("u-student")).toMatchObject({ status: "Approved", criteriaMet: TUTOR_CRITERIA_IDS.slice(1) });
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

  it("lets the admin delete an application without removing the Tutor role", async () => {
    const app = await tutorApplications.submit(student, input);
    await tutorApplications.decide(app.id, { decision: "Approve" });
    await tutorApplications.remove(app.id);
    expect(tutorApplications.listAll()).toHaveLength(0);
    expect(auth.findUser("u-student").roles).toContain("tutor");
    await expect(tutorApplications.remove(app.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("mock profile, settings, privacy, notifications and activity (M2, M9)", () => {
  it("validates and saves a profile, including the display name, and keeps old data on failure", async () => {
    await expect(profiles.update("u-student", { name: "A", headline: "", bio: "" })).rejects.toMatchObject({ code: "VALIDATION_ERROR", details: { name: expect.any(String) } });
    await expect(profiles.update("u-student", { name: "Valid Name", headline: "x".repeat(101), bio: "" })).rejects.toMatchObject({ details: { headline: expect.any(String) } });
    expect(auth.findUser("u-student").name).toBe("Demo Student");
    await profiles.update("u-student", { name: "  Sana Malik ", headline: "Student", bio: "Learning Python." });
    expect(auth.findUser("u-student").name).toBe("Sana Malik");
    expect(profiles.get("u-student")).toMatchObject({ headline: "Student", bio: "Learning Python." });
  });

  it("accepts only supported picture types and sizes", async () => {
    await expect(profiles.setPicture("u-student", { name: "a.gif", type: "image/gif", size: 10 }, "data:")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(profiles.setPicture("u-student", { name: "a.png", type: "image/png", size: 2 * 1024 * 1024 }, "data:")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(profiles.get("u-student").picture).toBeNull();
    await profiles.setPicture("u-student", { name: "a.png", type: "image/png", size: 1000 }, "data:image/png;base64,AAAA");
    expect(profiles.get("u-student").picture).toBe("data:image/png;base64,AAAA");
    await profiles.removePicture("u-student");
    expect(profiles.get("u-student").picture).toBeNull();
  });

  it("rejects unsupported preferences and keeps previous values; saves valid ones", async () => {
    await expect(settings.save("u-student", "preferences", { language: "fr", categories: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(settings.save("u-student", "preferences", { language: "ur", categories: ["cobol"] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(settings.get("u-student").preferences).toMatchObject({ language: "en", categories: [] });
    await settings.save("u-student", "preferences", { language: "ur", categories: ["python"] });
    expect(settings.get("u-student").preferences).toMatchObject({ language: "ur", categories: ["python"] });
    expect(readKey(preferences.languageKey("u-student"), "en")).toBe("ur");
    await expect(settings.save("u-student", "nonsense", {})).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("enforces privacy settings on what other users can see", async () => {
    await profiles.update("u-student", { name: "Sana Malik", headline: "Student", bio: "Hello" });
    expect(profiles.getPublic("someone", "u-student")).toMatchObject({ name: "Sana Malik", learning: null });
    await settings.save("u-student", "privacy", { profileVisible: true, showLearning: true });
    expect(profiles.getPublic("someone", "u-student").learning).toEqual({ enrolledCourses: 0 });
    await settings.save("u-student", "privacy", { profileVisible: false, showLearning: false });
    expect(() => profiles.getPublic("someone", "u-student")).toThrow(/private/);
    expect(profiles.getPublic("u-student", "u-student").name).toBe("Sana Malik");
    await expect(settings.save("u-student", "privacy", { profileVisible: "yes", showLearning: false })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(settings.get("u-student").privacy.profileVisible).toBe(false);
  });

  it("notifies only the relevant users for content events and respects their preferences", async () => {
    const sub = await review.saveSubmission("t-alan-smith", { type: "Video", title: "Closures explained", description: "How closures capture variables in JavaScript.", categoryId: "javascript", file: { name: "a.mp4" } }, { submit: true });
    expect(notifications.list("u-tutor").map((n) => n.title)).toEqual(["“Closures explained” was submitted for review"]);
    expect(notifications.list("u-admin")[0]).toMatchObject({ category: "content", title: expect.stringContaining("awaiting forwarding") });
    expect(notifications.list("u-student")).toHaveLength(0);
    expect(notifications.list("u-checker")).toHaveLength(0);

    await review.forwardToChecker(sub.id, "u-checker");
    expect(notifications.list("u-checker")[0].href).toBe(`/checker/review/${sub.id}`);
    expect(notifications.list("u-tutor")[0].title).toMatch(/with a Content Checker/);

    await settings.save("u-tutor", "notifications", { content: false, account: true, course: true });
    await review.submitRecommendation(sub.id, "u-checker", { recommendation: "Approve", comments: "Accurate and clear." });
    await review.decide(sub.id, { decision: "Publish" });
    expect(notifications.list("u-tutor")).toHaveLength(2); // nothing new after turning content notices off
    expect(notifications.list("u-admin")[0].title).toMatch(/recommendation received/);
  });

  it("marks notifications read one by one and all at once", async () => {
    await learning.enroll("u-student", "modern-javascript-deep-dive");
    const [first] = notifications.list("u-student");
    expect(first).toMatchObject({ category: "course", readAt: null });
    notifications.markRead("u-student", first.id);
    expect(notifications.list("u-student")[0].readAt).toBeTruthy();
    notifications.markAllRead("u-student");
    expect(notifications.list("u-student").every((n) => n.readAt)).toBe(true);
  });

  it("notifies an applicant of the Tutor application result", async () => {
    const student = { id: "u-student", name: "Demo Student", email: "student@demo.tutorial.com", roles: ["student"] };
    const app = await tutorApplications.submit(student, { bio: "I have taught Python to undergraduates for five years.", languages: ["python"], qualifications: "MSc Computer Science", sampleUrl: "" });
    expect(notifications.list("u-admin")[0].title).toMatch(/New Tutor application/);
    await tutorApplications.decide(app.id, { decision: "Approve", criteriaMet: TUTOR_CRITERIA_IDS });
    expect(notifications.list("u-student")[0]).toMatchObject({ category: "account", title: "Your Tutor application was approved" });
  });

  it("records activity for the user only", async () => {
    await profiles.update("u-student", { name: "Sana Malik", headline: "", bio: "" });
    await auth.login({ email: "student@demo.tutorial.com" });
    expect(activity.list("u-student").map((e) => e.text)).toEqual(["Signed in", "Updated profile"]);
    expect(activity.list("u-admin")).toHaveLength(0);
  });
});

describe("AskTutor reply language and recommendations (M6-FE-5, M6-FE-9)", () => {
  const lesson = { id: "modern-javascript-deep-dive-s1-l1", title: "Why ES6+ matters" };
  it("answers in a supported language, rejects an unsupported one, and recommends related courses", async () => {
    await askTutor.ask("u-lang", lesson, { question: "What is this?", language: "ur" });
    expect(askTutor.getHistory("u-lang", lesson.id).at(-1).text).toMatch(/Urdu/);
    await expect(askTutor.ask("u-lang", lesson, { question: "Hi", language: "xx" })).rejects.toMatchObject({ code: "UNSUPPORTED_LANGUAGE" });
    expect(askTutor.recommend("modern-javascript-deep-dive").length).toBeGreaterThan(0);
    expect(askTutor.recommend(undefined)).toEqual([]);
  });
});

describe("mock tutor profiles, search and suggestions (G11, M8-FE-1)", () => {
  it("finds tutors by name, builds a profile with totals, and suggests titles and tutors", async () => {
    const found = await catalog.searchTutors("alan");
    expect(found.map((t) => t.id)).toEqual(["t-alan-smith"]);
    const profile = await catalog.getTutorProfile("t-alan-smith");
    expect(profile).toMatchObject({ name: "Dr. Alan Smith", courseCount: (await catalog.listTutorContent("t-alan-smith")).courses.length });
    expect(profile.views).toBeGreaterThan(0);
    expect(await catalog.getTutorProfile("t-nobody")).toBeNull();
    expect(await catalog.suggest("")).toEqual([]);
    const suggestions = await catalog.suggest("python");
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every((s) => ["course", "video", "tutor"].includes(s.kind))).toBe(true);
  });
});

describe("Up next ranking", () => {
  it("puts the same language first, then the same tutor, then the most viewed, and leaves out the current video", () => {
    const current = { id: "v0", categoryId: "python", tutorId: "t1" };
    const videos = [current, { id: "a", categoryId: "java", tutorId: "t1", views: 50 }, { id: "b", categoryId: "python", tutorId: "t2", views: 1 }, { id: "c", categoryId: "php", tutorId: "t2", views: 99 }, { id: "d", categoryId: "python", tutorId: "t1", views: 0 }];
    expect(relatedVideos(current, videos).map((v) => v.id)).toEqual(["d", "b", "a", "c"]);
  });
});
