import { expect, test } from "@playwright/test";
import { chooseChecker, signIn, signOut, watchErrors } from "./helpers";

const MP4 = { name: "lesson.mp4", mimeType: "video/mp4", buffer: Buffer.from("mock video bytes") };
const DESCRIPTION = "A short, clear walkthrough written for the end-to-end test suite of the platform.";

async function fillVideoDetails(page, title) {
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Description/).fill(DESCRIPTION);
  await page.getByLabel(/^Programming language/).selectOption({ index: 1 });
}

test.describe("Tutor wizards (M3-FE-1, M3-FE-9, M3-FE-10)", () => {
  test("video wizard validates each step, saves a draft, resumes it and submits", async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, "tutor");
    await page.goto("/studio/new");
    await page.getByRole("link", { name: "Start" }).first().click();
    await page.goto("/studio/new?type=video");

    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Upload a video file.")).toBeVisible();
    await page.getByLabel(/Choose a video/).setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
    await expect(page.getByText(/Unsupported format/)).toBeVisible();
    await page.getByLabel(/Choose a video/).setInputFiles(MP4);
    await expect(page.getByText("lesson.mp4")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("button", { name: "Continue" }).click(); // empty details
    await expect(page.getByText(/title/i).first()).toBeVisible();
    await fillVideoDetails(page, "E2E Closures Explained");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();

    await page.goto("/studio");
    await expect(page.getByText("E2E Closures Explained")).toBeVisible();
    await page.getByRole("row", { name: /E2E Closures Explained/ }).getByRole("link", { name: /Resume|Edit|Continue/ }).click();
    await expect(page.getByText("lesson.mp4")).toBeVisible(); // the saved file is restored on step 1
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel(/^Title/)).toHaveValue("E2E Closures Explained");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("lesson.mp4 (mock upload)")).toBeVisible();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("video details: subtitles and notes are optional, validated, and shown on the review step (M7-FE-4, M4-FE-5)", async ({ page }) => {
    await signIn(page, "tutor");
    await page.goto("/studio/new?type=video");
    await page.getByLabel(/Choose a video/).setInputFiles(MP4);
    await page.getByRole("button", { name: "Continue" }).click();
    await fillVideoDetails(page, "E2E Subtitles And Notes");
    await page.getByLabel("Subtitles", { exact: true }).selectOption("auto");
    await expect(page.getByText(/speech-to-text service, which is not configured/)).toBeVisible();
    await page.getByLabel("Subtitles", { exact: true }).selectOption("upload");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/Choose a WebVTT/).first()).toBeVisible(); // upload chosen but no file
    await page.getByLabel("Subtitle file (.vtt)").setInputFiles({ name: "captions.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
    await expect(page.getByText("Unsupported file type. Use a WebVTT (.vtt) file.")).toBeVisible();
    await page.getByLabel("Subtitle file (.vtt)").setInputFiles({ name: "captions.vtt", mimeType: "text/vtt", buffer: Buffer.from("WEBVTT") });
    await page.getByLabel(/^Study notes/).setInputFiles({ name: "notes.exe", mimeType: "application/octet-stream", buffer: Buffer.from("x") });
    await expect(page.getByText("Unsupported file type. Use a PDF, TXT or Markdown file.")).toBeVisible();
    await page.getByLabel(/^Study notes/).setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("captions.vtt")).toBeVisible();
    await expect(page.getByText("notes.pdf")).toBeVisible();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  });

  test("course wizard enforces details and curriculum, then submits", async ({ page }) => {
    await signIn(page, "tutor");
    await page.goto("/studio/new?type=course");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/title/i).first()).toBeVisible();
    await fillVideoDetails(page, "E2E Course Basics");
    await page.getByLabel(/^Level/).selectOption({ index: 1 });
    await page.getByLabel(/^Price/).fill("abc");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/price/i).first()).toBeVisible();
    await page.getByLabel(/^Price/).fill("19.99");
    await page.getByRole("button", { name: "Continue" }).click();

    await page.getByRole("button", { name: "Continue" }).click(); // empty curriculum
    await expect(page.getByText(/section|lesson/i).first()).toBeVisible();
    await page.getByLabel("Section title").fill("Getting started");
    await page.getByLabel("Lesson 1 title").fill("Welcome");
    // Reordering: the move buttons (keyboard) and drag and drop give the same result.
    await page.getByRole("button", { name: "Add lesson" }).click();
    await page.getByLabel("Lesson 2 title").fill("Setup");
    await page.getByRole("button", { name: "Move lesson 2 of section 1 up" }).click();
    await expect(page.getByLabel("Lesson 1 title")).toHaveValue("Setup");
    await page.getByTestId("drag-lesson-1-2").dragTo(page.getByLabel("Lesson 1 title"));
    await expect(page.getByLabel("Lesson 1 title")).toHaveValue("Welcome");
    await page.getByRole("button", { name: "Add section" }).click();
    await page.getByLabel("Section title").nth(1).fill("Going further");
    await page.getByLabel("Lesson 1 title").nth(1).fill("Next steps");
    await page.getByRole("button", { name: "Move section 2 up" }).click();
    await expect(page.getByLabel("Section title").first()).toHaveValue("Going further");
    await page.getByTestId("drag-section-2").dragTo(page.getByLabel("Section title").first());
    await expect(page.getByLabel("Section title").first()).toHaveValue("Getting started");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Getting started (2), Going further (1)")).toBeVisible();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  });
});

test.describe("review workflow: Tutor, Admin, Checker (M3-FE-2 to M3-FE-5)", () => {
  async function submitVideo(page, title) {
    await signIn(page, "tutor");
    await page.goto("/studio/new?type=video");
    await page.getByLabel(/Choose a video/).setInputFiles(MP4);
    await page.getByRole("button", { name: "Continue" }).click();
    await fillVideoDetails(page, title);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
    await signOut(page);
  }

  async function forward(page, title) {
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Awaiting forwarding/ }).click();
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Forward to checker" }).click();
    await chooseChecker(page.getByRole("dialog", { name: "Forward to Content Checker" }).getByLabel("Content Checker"), "Demo Content Checker");
    await page.getByRole("button", { name: "Forward", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Forward to Content Checker" })).toHaveCount(0); // saved before leaving
    await signOut(page);
  }

  async function checkerReview(page, title, recommendation, comments) {
    await signIn(page, "checker");
    await page.goto("/checker/queue");
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("link", { name: "Review" }).click();
    await page.getByRole("button", { name: "Send to administrator" }).click();
    await expect(page.getByText(/recommendation|comments/i).first()).toBeVisible(); // incomplete review refused
    await page.getByLabel(recommendation).check();
    if (String(recommendation).includes("approval")) await page.getByRole("button", { name: "Mark all as met" }).click(); // every criterion confirmed
    await page.getByLabel(/Comments for the administrator/).fill(comments);
    await page.getByRole("button", { name: "Send to administrator" }).click();
    await expect(page.getByText("Your recommendation was sent to the administrator.")).toBeVisible();
    await signOut(page);
  }

  async function adminDecision(page, title, decisionLabel) {
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Decision needed/ }).click();
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Decide" }).click();
    await page.getByLabel(decisionLabel).check();
  }

  test("approve path: forward, Checker approves, Admin publishes", async ({ page }) => {
    const errors = watchErrors(page);
    const title = "E2E Publish Path";
    await submitVideo(page, title);
    await forward(page, title);
    await checkerReview(page, title, /^Recommend approval/, "Accurate and well structured for learners.");
    await adminDecision(page, title, /^Approve and publish/);
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Published/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("reject path: Checker rejects, Admin is warned before publishing, returns it with a note, Tutor sees it", async ({ page }) => {
    const title = "E2E Return Path";
    await submitVideo(page, title);
    await forward(page, title);
    await checkerReview(page, title, /^Recommend rejection/, "The audio is unclear in the second half.");
    await adminDecision(page, title, /^Approve and publish/);
    await expect(page.getByText(/recommended rejection.*direct decision/)).toBeVisible(); // D3 as revised: allowed, with a warning
    await page.getByLabel(/^Decline/).check();
    await expect(page.getByText(/remarks above are sent to the Tutor/)).toBeVisible();
    await page.getByLabel(/Your message instead/).fill("short");
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await expect(page.getByText(/at least/i).first()).toBeVisible();
    await page.getByLabel(/Your message instead/).fill(""); // declined with the Checker's remarks
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Declined/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    await signOut(page);
    await signIn(page, "tutor");
    await page.goto("/studio");
    await expect(page.getByText(title).first()).toBeVisible();
  });

  test("direct decision: the Admin plays and publishes a submission without a Checker (D3 as revised 2026-12-12)", async ({ page }) => {
    const errors = watchErrors(page);
    const title = "E2E Direct Publish";
    await submitVideo(page, title);
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Awaiting forwarding/ }).click();
    const row = page.getByRole("row", { name: new RegExp(title) });
    await row.getByRole("button", { name: `Play ${title}` }).click();
    await expect(page.getByRole("dialog", { name: `Preview: ${title}` })).toBeVisible();
    await page.getByRole("dialog", { name: `Preview: ${title}` }).getByRole("button", { name: "Close dialog" }).click();
    await row.getByRole("button", { name: "Decide now" }).click();
    await expect(page.getByText("No Content Checker has reviewed this yet.")).toBeVisible();
    await page.getByLabel(/^Approve and publish/).check();
    await expect(page.getByText(/direct decision/)).toBeVisible();
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Published/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("reassign path: Admin sends the review to a different Checker", async ({ page }) => {
    const title = "E2E Reassign Path";
    await submitVideo(page, title);
    await forward(page, title);
    await checkerReview(page, title, /^Recommend rejection/, "Needs a second opinion on accuracy.");
    await adminDecision(page, title, /^Reassign/);
    await chooseChecker(page.getByRole("dialog").getByLabel("New Content Checker"), "Farah Iqbal");
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /With checker/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) }).getByText("Farah Iqbal")).toBeVisible();
  });

  test("content manager: Tutor revises returned content and resubmits; Admin removes content with a reason", async ({ page }) => {
    const title = "E2E Revise Path";
    await submitVideo(page, title);
    await forward(page, title);
    await checkerReview(page, title, /^Recommend rejection/, "The examples contain mistakes.");
    await adminDecision(page, title, /^Decline/);
    await page.getByLabel(/Your message instead/).fill("Correct the examples and resubmit.");
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Declined/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    await signOut(page);

    await signIn(page, "tutor");
    await page.goto("/studio/content");
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("link", { name: "Revise", exact: true }).click();
    await expect(page.getByText("Returned with feedback")).toBeVisible();
    await expect(page.getByText("Correct the examples and resubmit.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
    await page.goto("/studio/content");
    await expect(page.getByRole("row", { name: new RegExp(title) }).getByText("Pending forwarding")).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: /Remove/ })).toHaveCount(0); // under review
    await signOut(page);

    await signIn(page, "admin");
    await page.goto("/admin/content");
    await page.getByRole("button", { name: `Remove ${title}` }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText(/Record a reason/).first()).toBeVisible();
    await page.getByLabel(/^Reason/).fill("Violates the content guidelines.");
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText(/was removed and the Tutor was notified/)).toBeVisible();
    await page.getByRole("tab", { name: /Removed/ }).click();
    const row = page.getByRole("row", { name: new RegExp(title) });
    await expect(row).toContainText(/Deletes on \d/);

    // The Admin deletes it for good (owner's request, 2026-12-28); Cancel keeps it.
    const dialog = page.getByRole("dialog", { name: "Delete for good" });
    await row.getByRole("button", { name: `Delete ${title} for good` }).click();
    await expect(dialog).toContainText("can't be undone");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: `Delete ${title} for good` }).click();
    await dialog.getByRole("button", { name: "Delete for good" }).click();
    await expect(page.getByText(`“${title}” was deleted for good.`)).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  test("a Checker cannot open a submission assigned to someone else", async ({ page }) => {
    await signIn(page, "checker");
    await page.goto("/checker/review/sub-105");
    await expect(page.getByText(/Not assigned to you|not found/i).first()).toBeVisible();
  });
});

test.describe("published standalone videos (M3-FE-1, M4-FE-1)", () => {
  test("a video published through the review workflow appears in Explore and a Student can watch it", async ({ page }) => {
    const errors = watchErrors(page);
    const title = "E2E Watch Published Video";
    await signIn(page, "tutor");
    await page.goto("/studio/new?type=video");
    await page.getByLabel(/Choose a video/).setInputFiles(MP4);
    await page.getByRole("button", { name: "Continue" }).click();
    await fillVideoDetails(page, title);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
    await signOut(page);
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Awaiting forwarding/ }).click();
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Forward to checker" }).click();
    await chooseChecker(page.getByRole("dialog", { name: "Forward to Content Checker" }).getByLabel("Content Checker"), "Demo Content Checker");
    await page.getByRole("button", { name: "Forward", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Forward to Content Checker" })).toHaveCount(0);
    await signOut(page);
    await signIn(page, "checker");
    await page.goto("/checker/queue");
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("link", { name: "Review" }).click();
    await page.getByLabel(/^Recommend approval/).check();
    await page.getByRole("button", { name: "Mark all as met" }).click();
    await page.getByLabel(/Comments for the administrator/).fill("Accurate and well structured for learners.");
    await page.getByRole("button", { name: "Send to administrator" }).click();
    await expect(page.getByText("Your recommendation was sent to the administrator.")).toBeVisible();
    await signOut(page);
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Decision needed/ }).click();
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Decide" }).click();
    await page.getByLabel(/^Approve and publish/).check();
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Published/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    await signOut(page);

    await signIn(page, "student");
    await page.goto("/explore");
    await page.getByRole("link", { name: new RegExp(title) }).click();
    await expect(page).toHaveURL(/\/videos\//);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: /Play/ }).first().click();
    await page.goto("/history");
    await page.getByRole("link", { name: title }).click(); // history links back to the video, not a course route
    await expect(page).toHaveURL(/\/videos\//);
    await page.goto("/videos/does-not-exist");
    await expect(page.getByText("Video not found")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
