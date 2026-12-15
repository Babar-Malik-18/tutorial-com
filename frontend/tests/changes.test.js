import { beforeEach, describe, expect, it } from "vitest";
import { changesBetween, isMinorEdit, lockedVideoError } from "@/lib/changes";
import { review } from "@/lib/api/mock";
import { changeHeadline } from "@/components/review/ChangeSummary";

/** Edits of published content (M3-FE-8; owner's decisions, 2026-12-15): what changed, minor edits, the video lock, withdraw. */
const video = { type: "Video", title: "Closures", description: "How closures work.", categoryId: "javascript", file: { uploadId: "v1", name: "a.mp4" }, thumbnail: { uploadId: "t1" }, subtitles: { tracks: [] }, chapters: [] };
const course = {
  type: "Course",
  title: "Pandas",
  description: "DataFrames.",
  categoryId: "python",
  level: "Beginner",
  priceMinor: 1000,
  sections: [{ id: "s1", title: "Basics", lessons: [{ id: "l1", title: "Intro", file: { uploadId: "v1", name: "1.mp4" } }, { id: "l2", title: "Frames", file: { uploadId: "v2", name: "2.mp4" } }] }],
};

describe("what an edit changes", () => {
  it("lists video changes with before and after, and title, description or thumbnail alone is minor", () => {
    expect(changesBetween(video, { ...video })).toEqual([]);
    const minor = changesBetween(video, { ...video, title: "Closures, explained", thumbnail: { uploadId: "t2" } });
    expect(minor).toEqual([
      { field: "title", label: "Title", kind: "text", before: "Closures", after: "Closures, explained" },
      { field: "thumbnail", label: "Thumbnail", kind: "thumbnail", before: { uploadId: "t1" }, after: { uploadId: "t2" } },
    ]);
    expect(isMinorEdit(minor)).toBe(true);
    const bigger = changesBetween(video, { ...video, categoryId: "python", subtitles: { tracks: [{ language: "ur", uploadId: "s9" }] } });
    expect(bigger.map((c) => c.label)).toEqual(["Programming language", "Subtitles"]);
    expect(isMinorEdit(bigger)).toBe(false);
    expect(isMinorEdit([])).toBe(false);
    expect(changeHeadline(bigger)).toBe("Programming language, Subtitles");
    expect(changeHeadline([...minor, ...bigger])).toBe("Title, Thumbnail, Programming language and 1 more");
  });

  it("lists course changes: price, renamed, new, removed and moved lessons, sections", () => {
    const [section] = course.sections;
    const edited = { ...course, priceMinor: 0, sections: [{ ...section, lessons: [section.lessons[1], { ...section.lessons[0], title: "Welcome" }, { title: "Groupby", file: { uploadId: "v3", name: "3.mp4" } }] }, { title: "Extras", lessons: [] }] };
    expect(changesBetween(course, edited).map((c) => `${c.label}: ${c.before} → ${c.after}`)).toEqual([
      "Price: 1000 → 0",
      "New section: null → Extras",
      "Lesson renamed: Basics · Intro → Basics · Welcome",
      "New lesson: null → Basics · Groupby",
      "Lesson order: Previous order → Lessons or sections were moved",
    ]);
    const removed = changesBetween(course, { ...course, sections: [{ ...section, lessons: [section.lessons[0]] }] });
    expect(removed.map((c) => c.label)).toEqual(["Lesson removed"]);
  });

  it("shows long text in full, names swapped files, and spots a lesson moved to another section (security review)", () => {
    const long = `${"a".repeat(1500)} changed at the end`;
    expect(changesBetween(video, { ...video, description: long })[0].after).toBe(long);
    const withNotes = { ...video, notes: { uploadId: "n1", fileName: "notes.pdf" } };
    expect(changesBetween(withNotes, { ...withNotes, notes: { uploadId: "n2", fileName: "notes.pdf" } })[0]).toMatchObject({ label: "Study notes", before: "notes.pdf", after: "notes.pdf (new file)" });
    const [section] = course.sections;
    const moved = { ...course, sections: [{ ...section, lessons: [section.lessons[0]] }, { id: "s2", title: "More", lessons: [section.lessons[1]] }] };
    const original = { ...course, sections: [...course.sections, { id: "s2", title: "More", lessons: [] }] };
    const found = changesBetween(original, moved);
    expect(found.map((c) => c.label)).toEqual(["Lesson moved to another section", "Lesson order"]);
    expect(isMinorEdit([...found, { field: "title" }])).toBe(false);
  });

  it("keeps the published video and the videos of existing lessons", () => {
    expect(lockedVideoError(null, video)).toBeNull();
    expect(lockedVideoError(video, { ...video, title: "New" })).toBeNull();
    expect(lockedVideoError(video, { ...video, file: { uploadId: "v9" } })).toMatch(/can't change/);
    const [section] = course.sections;
    expect(lockedVideoError(course, { ...course, sections: [{ ...section, lessons: [...section.lessons, { title: "New", file: { uploadId: "v9" } }] }] })).toBeNull();
    expect(lockedVideoError(course, { ...course, sections: [{ ...section, lessons: [{ ...section.lessons[0], file: { uploadId: "v9" } }] }] })).toMatch(/can't change/);
  });
});

describe("mock edits: minor edits, the lock and withdrawing", () => {
  beforeEach(() => localStorage.clear());

  const published = async () => {
    const original = { type: "Video", title: "Loops in Python", description: "A short clip about loops in Python.", categoryId: "python", file: { name: "a.mp4", sizeBytes: 10, mimeType: "video/mp4", storage: "mock" } };
    const created = await review.saveSubmission("t-alan-smith", original, { submit: true });
    await review.decide(created.id, { decision: "Publish" });
    return created.id;
  };

  it("sends a minor edit straight to the Admin, records the changes, and lets the Tutor withdraw it", async () => {
    const id = await published();
    const copy = await review.revise("t-alan-smith", id);
    await expect(review.saveSubmission("t-alan-smith", { ...copy }, { submit: true })).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: /Nothing has changed/ });
    const saved = await review.saveSubmission("t-alan-smith", { ...copy, title: "Loops, in practice" }, { submit: true });
    expect(saved).toMatchObject({ status: "AwaitingAdmin", minorEdit: true });
    expect(saved.changes).toEqual([{ field: "title", label: "Title", kind: "text", before: "Loops in Python", after: "Loops, in practice" }]);
    await expect(review.withdraw("t-wei-zhang", copy.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(review.withdraw("t-alan-smith", id)).rejects.toMatchObject({ code: "INVALID_STATE" });
    expect(await review.withdraw("t-alan-smith", copy.id)).toMatchObject({ status: "Draft", submittedAt: null });
    expect(review.getSubmission(id)).toMatchObject({ status: "Published", title: "Loops in Python" });
  });

  it("keeps a Checker's review, binds the decision to the version seen, and never publishes an edit without its original", async () => {
    const id = await published();
    const copy = await review.revise("t-alan-smith", id);
    const saved = await review.saveSubmission("t-alan-smith", { ...copy, categoryId: "java" }, { submit: true });
    await review.forwardToChecker(copy.id, "c-farah");
    await review.submitRecommendation(copy.id, "c-farah", { recommendation: "Reject", comments: "The category is wrong for this." });
    await expect(review.withdraw("t-alan-smith", copy.id)).rejects.toMatchObject({ code: "INVALID_STATE" });
    await expect(review.decide(copy.id, { decision: "Publish", submittedAt: "2000-01-01T00:00:00.000Z" })).rejects.toMatchObject({ code: "INVALID_STATE" });
    await review.decide(copy.id, { decision: "Return", note: "Keep the original category.", submittedAt: saved.submittedAt });
    await review.remove({ id: "u-admin", roles: ["admin"] }, id, { reason: "Removed for the security review test." });
    await expect(review.saveSubmission("t-alan-smith", { ...copy, title: "Loops, again" }, { submit: true })).rejects.toMatchObject({ code: "INVALID_STATE" });
  });

  it("refuses a new video file in an edit of a published video", async () => {
    const copy = await review.revise("t-alan-smith", await published());
    await expect(review.saveSubmission("t-alan-smith", { ...copy, file: { ...copy.file, name: "b.mp4" } }, { submit: true })).rejects.toMatchObject({ code: "VALIDATION_ERROR", details: { file: expect.stringMatching(/can't change/) } });
  });
});
