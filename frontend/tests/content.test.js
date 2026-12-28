import { describe, expect, it } from "vitest";
import { review } from "@/lib/api/mock";

const tutor = { id: "u-tutor", name: "Dr. Alan Smith", roles: ["student", "tutor"], tutorId: "t-alan-smith" };
const other = { id: "u-other", name: "Other", roles: ["student", "tutor"], tutorId: "t-sara-khan" };
const admin = { id: "u-admin", name: "Admin", roles: ["admin"] };
const draft = { type: "Video", title: "Closures", description: "A short walkthrough of closures for beginners.", categoryId: "javascript", file: { name: "a.mp4", sizeBytes: 10, type: "video/mp4" } };

describe("edit and remove content (M3-FE-6, M3-FE-8, M3-FE-10)", () => {
  it("lets the owner edit a returned item, which restarts review and clears old feedback", async () => {
    const saved = await review.saveSubmission("t-alan-smith", draft, { submit: true });
    await review.forwardToChecker(saved.id, "u-checker");
    await review.submitRecommendation(saved.id, "u-checker", { recommendation: "Reject", comments: "Audio is unclear throughout." });
    await review.decide(saved.id, { decision: "Return", note: "Please fix the audio." });
    expect(review.getSubmission(saved.id).status).toBe("Rejected");
    await expect(review.saveSubmission("t-sara-khan", { ...saved, title: "Stolen" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const again = await review.saveSubmission("t-alan-smith", { ...review.getSubmission(saved.id), title: "Closures v2" }, { submit: true });
    expect(again).toMatchObject({ status: "Submitted", title: "Closures v2", recommendation: null, checkerComments: null, adminNote: null });
  });

  it("refuses edits to content under review (the re-review policy is not approved)", async () => {
    const saved = await review.saveSubmission("t-alan-smith", draft, { submit: true });
    await expect(review.saveSubmission("t-alan-smith", { ...saved, title: "Changed" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets a Tutor remove own drafts but not content under review or someone else's", async () => {
    const d = await review.saveSubmission("t-alan-smith", draft);
    await expect(review.remove(other, d.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await review.remove(tutor, d.id);
    expect(review.getSubmission(d.id).status).toBe("Removed");
    const s = await review.saveSubmission("t-alan-smith", draft, { submit: true });
    await expect(review.remove(tutor, s.id)).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("requires an Admin to record a reason when removing, and records it", async () => {
    const s = await review.saveSubmission("t-alan-smith", draft, { submit: true });
    await expect(review.remove(tutor, "sub-101")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.remove(admin, s.id, { reason: "short" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await review.remove(admin, s.id, { reason: "Duplicate of an existing course." });
    expect(review.getSubmission(s.id)).toMatchObject({ status: "Removed", removedBy: "u-admin", removalReason: "Duplicate of an existing course." });
    // It is deleted by itself 30 days later, or for good by an Admin (owner's request, 2026-12-28).
    const { removedAt, deletesAt } = review.getSubmission(s.id);
    expect(new Date(deletesAt) - new Date(removedAt)).toBe(30 * 24 * 60 * 60 * 1000);
    await expect(review.deleteForever(tutor, s.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await review.deleteForever(admin, s.id);
    expect(review.getSubmission(s.id)).toBeNull();
    await expect(review.deleteForever(admin, "sub-107")).rejects.toMatchObject({ code: "INVALID_STATE" }); // still published
  });
});

describe("revision replaces stale review state", () => {
  it("shows a resubmitted item as Submitted, not as its earlier Returned override", async () => {
    const s = await review.saveSubmission("t-alan-smith", draft, { submit: true });
    await review.forwardToChecker(s.id, "u-checker");
    await review.submitRecommendation(s.id, "u-checker", { recommendation: "Reject", comments: "Needs more work overall." });
    await review.decide(s.id, { decision: "Return", note: "Please rework the examples." });
    await review.saveSubmission("t-alan-smith", review.getSubmission(s.id), { submit: true });
    expect(review.listSubmissions().find((x) => x.id === s.id)).toMatchObject({ status: "Submitted", adminNote: null });
  });
});
