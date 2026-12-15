import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "../e2e/helpers";
import { apiAs, approve, courseBody, publishContent, realWebm } from "./support";

/**
 * Editing published content end to end (M3-FE-8; owner's decisions 2026-12-15): the video itself stays, its details and thumbnail
 * change; reviewers see what changed; a minor edit goes straight to the Admin; the Tutor can withdraw changes under review.
 */
test.describe.configure({ mode: "serial" });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const videoBody = (title) => ({ type: "Video", title, description: "A published video that the Tutor edits later.", categoryId: "python" });
const revisionOf = async (id) => (await (await apiAs("tutor")).get("/content")).data.items.find((c) => c.revisionOf === id);

test("a Tutor edits a published video's title and thumbnail (the video stays), withdraws, resubmits, and the Admin publishes the minor edit", async ({ page }) => {
  const errors = watchErrors(page);
  const id = await publishContent(videoBody("Editable Loops Video"));
  const before = (await (await apiAs("student")).get(`/catalog/videos/${id}`)).data;

  await signIn(page, "tutor");
  await page.goto("/studio/content");
  await page.getByRole("button", { name: "Edit Editable Loops Video" }).click();
  await expect(page).toHaveURL(/\/studio\/new\?draft=/);
  await expect(page.getByRole("heading", { name: "Edit video" })).toBeVisible();
  // The published video can't be replaced or removed in an edit.
  await expect(page.getByText("Published video")).toBeVisible();
  await expect(page.getByLabel("Replace the video file")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/^Title/).fill("Edited Loops Video");
  await page.getByRole("button", { name: "Pick a frame from the video" }).click();
  await expect(page.getByRole("button", { name: /Use frame \d as the thumbnail/ })).toHaveCount(3, { timeout: 20_000 });
  await page.getByRole("button", { name: "Use frame 3 as the thumbnail" }).click();
  await expect(page.getByRole("img", { name: "Chosen thumbnail" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  const changes = page.getByRole("list", { name: "What changed" });
  await expect(changes.getByText("Title", { exact: true })).toBeVisible();
  await expect(changes.getByText("Thumbnail", { exact: true })).toBeVisible();
  await expect(page.getByText(/Minor edit: only the title/)).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText(/minor edit, so they go straight to an administrator/)).toBeVisible();
  expect(await revisionOf(id)).toMatchObject({ status: "AwaitingAdmin", minorEdit: true });

  // Withdraw from the content list: back to a draft, the live version untouched.
  await page.goto("/studio/content");
  await expect(page.getByText("Changes in review").first()).toBeVisible();
  await page.getByRole("button", { name: "Withdraw the changes to Edited Loops Video" }).click();
  await expect(page.getByText(/were withdrawn from review/)).toBeVisible();
  expect((await revisionOf(id)).status).toBe("Draft");
  expect((await (await apiAs("student")).get(`/catalog/videos/${id}`)).data.title).toBe("Editable Loops Video");

  // Edit again: the saved changes come back; submit them.
  await page.getByRole("button", { name: "Edit Editable Loops Video" }).click();
  await expect(page.getByRole("heading", { name: "Edit video" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel(/^Title/)).toHaveValue("Edited Loops Video");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  // Opening the wizard again starts clean, not on the old "Submitted" screen.
  await page.goto("/studio/new?type=video");
  await expect(page.getByRole("heading", { name: "Upload a video" })).toBeVisible();

  const revision = await revisionOf(id);
  expect(revision).toMatchObject({ status: "AwaitingAdmin", minorEdit: true });
  expect(revision.changes.map((c) => c.field)).toEqual(["title", "thumbnail"]);
  await (await apiAs("admin")).post(`/reviews/${revision.id}/decision`, { decision: "Publish" });
  const after = (await (await apiAs("student")).get(`/catalog/videos/${id}`)).data;
  expect(after.title).toBe("Edited Loops Video");
  expect(after.thumbnailId).toBeTruthy();
  expect(after.thumbnailId).not.toBe(before.thumbnailId);
  expect(after.videoId).toBe(before.videoId); // the same video plays
  expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test("a Tutor edits two published courses one after the other; lesson videos stay, a new lesson is added, and the Admin sees the edit apart with what changed", async ({ page, browser }) => {
  const first = await publishContent(courseBody("Editable Course One"));
  await publishContent(courseBody("Editable Course Two"));
  await signIn(page, "tutor");
  await page.goto("/studio/content");
  await page.getByRole("button", { name: "Edit Editable Course One" }).click();
  await expect(page.getByLabel(/^Title/)).toHaveValue("Editable Course One");
  // A frame of the course's first lesson, from the video already uploaded.
  await page.getByRole("button", { name: "Pick a frame from the video" }).click();
  await expect(page.getByRole("button", { name: /Use frame \d as the thumbnail/ })).toHaveCount(3, { timeout: 20_000 });
  await page.getByLabel("Upload thumbnail").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Chosen thumbnail" })).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText(/Draft saved/)).toBeVisible();

  await page.goto("/studio/content");
  await page.getByRole("button", { name: "Edit Editable Course Two" }).click();
  await expect(page.getByLabel(/^Title/)).toHaveValue("Editable Course Two"); // not the first course's data
  await page.goto("/studio/content");
  await page.getByRole("row").filter({ hasText: "Editable Course One" }).getByRole("link", { name: "Edit", exact: true }).click(); // its saved draft
  await expect(page.getByLabel(/^Title/)).toHaveValue("Editable Course One");
  await expect(page.getByRole("img", { name: "Chosen thumbnail" })).toBeVisible(); // the saved picture loads back
  await page.getByRole("button", { name: "Continue" }).click();
  // Published lesson videos can't be replaced; a new lesson brings its own.
  await expect(page.getByText("Published video, can't be replaced")).toHaveCount(2);
  await expect(page.getByLabel("Replace the video for lesson 2 of section 1")).toHaveCount(0);
  await page.getByLabel("Lesson 1 title").fill("Welcome, updated");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await page.getByLabel("Lesson 3 title").fill("Loops in practice");
  await page.getByLabel("Video file for lesson 3 of section 1").setInputFiles({ name: "new-lesson.webm", mimeType: "video/webm", buffer: await realWebm() });
  await expect(page.getByText("new-lesson.webm")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("list", { name: "What changed" }).getByText("New lesson", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  const revision = await revisionOf(first);
  expect(revision).toMatchObject({ status: "Submitted", minorEdit: false });
  expect(revision.changes.map((c) => c.label)).toEqual(["Thumbnail", "Lesson renamed", "New lesson"]);

  // The Admin finds it under Edit reviews, not with new content, and sees what changed before deciding.
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const admin = await context.newPage();
  await signIn(admin, "admin");
  await admin.goto("/admin/approvals");
  await admin.getByRole("tab", { name: /Awaiting forwarding/ }).click();
  await expect(admin.getByRole("row").filter({ hasText: "Editable Course One" })).toHaveCount(0);
  await admin.getByRole("tab", { name: /Edit reviews/ }).click();
  await admin.getByRole("tab", { name: /Awaiting forwarding/ }).click();
  const row = admin.getByRole("row").filter({ hasText: "Editable Course One" });
  await expect(row).toContainText("Thumbnail, Lesson renamed, New lesson");
  await row.getByRole("button", { name: "Decide now" }).click();
  await expect(admin.getByRole("dialog").getByRole("list", { name: "What changed" })).toContainText("Loops in practice");
  await context.close();

  await approve(revision.id);
  const live = (await (await apiAs("admin")).get(`/content/${first}`)).data;
  expect(live.thumbnail?.uploadId).toBeTruthy();
  expect(live.sections[0].lessons.map((l) => l.title)).toEqual(["Welcome, updated", "Your first program", "Loops in practice"]);
  expect(live.sections[0].lessons[2].file.name).toBe("new-lesson.webm");
});
