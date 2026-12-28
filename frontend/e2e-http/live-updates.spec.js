import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "../e2e/helpers";
import { apiAs, realWebm, withFiles } from "./support";

/**
 * New work shows up by itself (owner's request, 2026-12-28; M3-FE-2, M3-FE-7, M9-FE-3): every page below stays open and is
 * never reloaded.
 */
const VTT = "WEBVTT\n\n00:00.000 --> 00:00.600\nWelcome to the lesson\n\n00:00.600 --> 00:01.200\nThis line was typed by the tutor\n";
const SOON = { timeout: 15_000 };
const alertIn = (page) => page.locator("[data-notice-alert]");

test("an upload reaches the Admin, and an approved one reaches the Checker, the Tutor, learners and visitors, without a reload", async ({ browser }) => {
  test.setTimeout(120_000);
  const title = `Live Update ${Date.now()}`;
  const open = async (role, path) => {
    const page = await (await browser.newContext()).newPage();
    const errors = watchErrors(page);
    if (role) await signIn(page, role);
    await page.goto(path);
    return { page, errors };
  };
  const [admin, checker, student, tutorPage, visitor] = await Promise.all([open("admin", "/admin/approvals"), open("checker", "/checker/queue"), open("student", "/"), open("tutor", "/studio"), open(null, "/")]);
  await admin.page.getByRole("tab", { name: /Awaiting forwarding/ }).click();
  await student.page.waitForTimeout(3000); // let the first quick checks learn where things stand

  // The Tutor uploads: the Admin gets an alert, and the row is in the open queue.
  const tutor = await apiAs("tutor");
  const subtitles = await tutor.upload("subtitle", Buffer.from(VTT), { type: "text/vtt", name: "en.vtt", language: "en" });
  const body = await withFiles(tutor, { type: "Video", title, description: "Checks that new work shows up by itself.", categoryId: "python", file: await tutor.upload("video", await realWebm(), { type: "video/webm", name: "live.webm", duration: 1 }), subtitles: { mode: "upload", tracks: [{ uploadId: subtitles.uploadId }] } });
  const sub = await tutor.post("/content", { ...body, submit: true });
  await expect(alertIn(admin.page).getByRole("link", { name: `New submission awaiting forwarding: ${title}` })).toHaveAttribute("href", "/admin/approvals", SOON);
  await expect(admin.page.getByRole("row", { name: new RegExp(title) })).toBeVisible(SOON);

  // Forwarded: the Checker gets an alert that opens the review.
  const adminApi = await apiAs("admin");
  const checkerId = (await adminApi.get("/reviews/checkers")).data.items.find((c) => c.name === "Demo Content Checker").id;
  await adminApi.post(`/reviews/${sub.id}/assign`, { checkerId });
  await expect(alertIn(checker.page).getByRole("link", { name: `New content assigned to you: ${title}` })).toHaveAttribute("href", `/checker/review/${sub.id}`, SOON);
  await expect(checker.page.getByRole("row", { name: new RegExp(title) })).toBeVisible(SOON);
  await (await apiAs("checker")).post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear for learners." });

  // Published: on the learner's open home page within seconds, on the visitor's at the next refresh, and the Tutor is told.
  await adminApi.post(`/reviews/${sub.id}/decision`, { decision: "Publish" });
  await expect(alertIn(tutorPage.page).getByRole("link", { name: `“${title}” was published` })).toHaveAttribute("href", `/videos/${sub.id}`, SOON);
  await alertIn(tutorPage.page).getByRole("link", { name: `“${title}” was published` }).click(); // at once: an alert stays for 8 seconds
  await expect(student.page.getByRole("article").filter({ hasText: title })).toBeVisible(SOON);
  await expect(visitor.page.getByRole("article").filter({ hasText: title })).toBeVisible({ timeout: 40_000 });

  // The alert opened the public page. There are no notes, so the transcript is the download.
  await expect(tutorPage.page.getByRole("heading", { name: title, level: 1 })).toBeVisible(SOON);
  await expect(tutorPage.page.getByRole("button", { name: "Notes" })).toHaveCount(0);
  for (const button of [tutorPage.page.getByRole("button", { name: "Transcript", exact: true }), tutorPage.page.getByRole("button", { name: "Download the transcript" })]) {
    await button.click();
    const dialog = tutorPage.page.getByRole("dialog", { name: "Download the transcript" });
    await expect(dialog.getByRole("listitem")).toHaveCount(5);
    const [download] = await Promise.all([tutorPage.page.waitForEvent("download"), dialog.getByRole("button", { name: "Download in English" }).click()]);
    await expect(dialog).toBeHidden();
    expect(download.suggestedFilename()).toMatch(/^live-update-\d+-transcript-en\.txt$/);
    const text = await readFile(await download.path(), "utf8");
    expect(text).toContain(title);
    expect(text).toContain("[0:00] This line was typed by the tutor");
  }
  for (const { errors } of [admin, checker, student, tutorPage, visitor]) expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});
