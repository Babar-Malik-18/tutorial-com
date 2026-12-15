import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "../e2e/helpers";
import { apiAs, approve, courseBody, publishContent, realWebm } from "./support";

/** Editing published content end to end (M3-FE-8; owner's report 2026-12-15): replace the video, change the thumbnail, publish. */
test.describe.configure({ mode: "serial" });

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const videoBody = (title) => ({ type: "Video", title, description: "A published video that the Tutor edits later.", categoryId: "python" });

test("a Tutor replaces a published video, picks a new thumbnail from it, and learners get both once published", async ({ page }) => {
  const errors = watchErrors(page);
  const id = await publishContent(videoBody("Editable Loops Video"));
  const before = (await (await apiAs("student")).get(`/catalog/videos/${id}`)).data;

  await signIn(page, "tutor");
  await page.goto("/studio/content");
  await page.getByRole("button", { name: "Edit Editable Loops Video" }).click();
  await expect(page).toHaveURL(/\/studio\/new\?draft=/);
  await expect(page.getByRole("heading", { name: "Edit video" })).toBeVisible();
  await page.getByLabel("Replace the video file").setInputFiles({ name: "replacement.webm", mimeType: "video/webm", buffer: await realWebm() });
  await expect(page.getByText("replacement.webm")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/^Title/).fill("Edited Loops Video");
  await expect(page.getByRole("button", { name: /Use frame \d as the thumbnail/ })).toHaveCount(3, { timeout: 20_000 });
  await page.getByRole("button", { name: "Use frame 3 as the thumbnail" }).click();
  await expect(page.getByRole("img", { name: "Chosen thumbnail" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();

  // The live video is untouched until the Admin publishes; meanwhile the content list says the changes are in review.
  expect((await (await apiAs("student")).get(`/catalog/videos/${id}`)).data.title).toBe("Editable Loops Video");
  await page.goto("/studio/content");
  await expect(page.getByText("Changes in review").first()).toBeVisible();
  // Opening the wizard again starts clean, not on the old "Submitted" screen.
  await page.goto("/studio/new?type=video");
  await expect(page.getByRole("heading", { name: "Upload a video" })).toBeVisible();

  const revision = (await (await apiAs("tutor")).get("/content")).data.items.find((c) => c.revisionOf === id);
  await approve(revision.id);
  const after = (await (await apiAs("student")).get(`/catalog/videos/${id}`)).data;
  expect(after.title).toBe("Edited Loops Video");
  expect(after.thumbnailId).toBeTruthy();
  expect(after.thumbnailId).not.toBe(before.thumbnailId);
  expect(after.videoId).toBeTruthy();
  expect(after.videoId).not.toBe(before.videoId); // the replacement file plays now
  expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test("a Tutor edits two published courses one after the other; each opens its own data, and a picture thumbnail is kept", async ({ page }) => {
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
  await page.getByLabel("Replace the video for lesson 2 of section 1").setInputFiles({ name: "new-lesson.webm", mimeType: "video/webm", buffer: await realWebm() });
  await expect(page.getByText("new-lesson.webm")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  const revision = (await (await apiAs("tutor")).get("/content")).data.items.find((c) => c.revisionOf === first);
  await approve(revision.id);
  const live = (await (await apiAs("admin")).get(`/content/${first}`)).data;
  expect(live.thumbnail?.uploadId).toBeTruthy();
  expect(live.sections[0].lessons[1].file.name).toBe("new-lesson.webm");
});
