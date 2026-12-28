import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "../e2e/helpers";
import { apiAs, approve, courseBody, publishContent, realWebm } from "./support";

/** Real video upload, storage and playback (M3-FE-1, M4-FE-1, M7-FE-1/4/5): the file goes to the API and streams back from it. */
test.describe.configure({ mode: "serial" });

const VTT_EN = "WEBVTT\n\n00:00.000 --> 00:00.600\nWelcome to the lesson\n\n00:00.600 --> 00:01.200\nThis line was typed by the tutor\n";
const VTT_UR = "WEBVTT\n\n00:00.000 --> 00:00.600\nسبق میں خوش آمدید\n";
const loaded = (page) => page.waitForFunction(() => (document.querySelector("video")?.readyState ?? 0) >= 2, null, { timeout: 15_000 });

test("a Tutor uploads a video and subtitles in the wizard; learners watch that file with those subtitles", async ({ page, browser }) => {
  const errors = watchErrors(page);
  const title = "Uploaded Closures Lesson";
  await signIn(page, "tutor");
  await page.goto("/studio/new?type=video");
  await page.getByLabel(/Choose a video/).setInputFiles({ name: "closures.webm", mimeType: "video/webm", buffer: await realWebm() });
  await expect(page.getByText("closures.webm")).toBeVisible();
  await expect(page.getByText(/uploaded to this platform/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Description/).fill("A real uploaded lesson, checked end to end through the browser.");
  await page.getByLabel(/^Programming language/).selectOption({ index: 1 });
  // Thumbnail, like YouTube: frames are taken from the chosen video in the browser, and one is saved (M3-FE-1).
  await expect(page.getByRole("button", { name: /Use frame \d as the thumbnail/ })).toHaveCount(3, { timeout: 20_000 });
  await page.getByRole("button", { name: "Use frame 2 as the thumbnail" }).click();
  await expect(page.getByRole("button", { name: "Use frame 2 as the thumbnail" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: "Chosen thumbnail" })).toBeVisible();
  await expect(page.getByText(/Automatic subtitles from the audio are not switched on/)).toBeVisible();
  await page.getByLabel("Subtitle file for English").setInputFiles({ name: "en.vtt", mimeType: "text/vtt", buffer: Buffer.from(VTT_EN) });
  await expect(page.getByText("en.vtt")).toBeVisible();
  // With no AI key on this server, translation says so and adds nothing (M7-FE-3).
  await page.getByRole("button", { name: "Translate from English" }).first().click();
  await expect(page.getByText(/Translation is not set up on this server/)).toBeVisible();
  await page.getByLabel(/Subtitle file for اردو/).setInputFiles({ name: "ur.vtt", mimeType: "text/vtt", buffer: Buffer.from(VTT_UR) });
  await expect(page.getByText("ur.vtt")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/English, .*Urdu|Urdu.*English/)).toBeVisible();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  await signOut(page);

  const tutor = await apiAs("tutor");
  const id = (await tutor.get("/content")).data.items.find((c) => c.title === title).id;

  // Not published yet: a learner cannot see or stream it.
  const early = await browser.newPage();
  await signIn(early, "student");
  await early.goto(`/videos/${id}`);
  await expect(early.getByRole("heading", { name: "Video not found" })).toBeVisible();
  await early.close();

  await approve(id);
  await signIn(page, "student");
  // No AI key on the test server, so the captions the server would have made are supplied here.
  await page.route("**/api/v1/captions/**", (route) => {
    const language = new URL(route.request().url()).searchParams.get("language");
    return language === "hi" ? route.fulfill({ json: { success: true, data: { language, cues: [{ start: 0, end: 60, text: "पाठ में स्वागत है" }, { start: 60, end: 90, text: "दूसरी पंक्ति" }] } } }) : route.continue();
  });
  await page.goto(`/videos/${id}`);
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  await loaded(page);
  const video = page.locator("video");
  await expect(video).toHaveAttribute("src", /\/api\/v1\/media\//);
  expect(await video.evaluate((v) => v.videoWidth)).toBe(160); // the frames we recorded, not a placeholder
  await expect(page.getByText(/Demo playback/)).toHaveCount(0);
  await expect(video).toHaveAttribute("poster", /\/api\/v1\/thumbnails\//); // the chosen frame shows before playback
  const transcript = page.getByRole("tabpanel", { name: "Transcript" });
  await expect(transcript.getByText("This line was typed by the tutor")).toBeVisible(); // the transcript is the uploaded file
  await page.getByLabel("Subtitles").selectOption({ label: "اردو (Urdu)" });
  await expect(transcript.getByText("سبق میں خوش آمدید")).toBeVisible();
  await expect(transcript.getByText("This line was typed by the tutor")).toHaveCount(0);
  await expect(page.getByTestId("subtitle")).toHaveText(/سبق میں خوش آمدید/); // drawn over the video too
  // A language the Tutor did not provide is offered as auto captions, and only its current line is highlighted (M7-FE-1).
  await page.getByLabel("Subtitles").selectOption({ label: "हिन्दी (Hindi) (auto captions)" });
  await expect(transcript.getByText("पाठ में स्वागत है")).toBeVisible();
  await expect(page.getByTestId("subtitle")).toHaveText(/पाठ में स्वागत है/);
  await expect(transcript.locator('[aria-current="true"]')).toHaveCount(1);
  // The transcript can be downloaded in any language, also one the Tutor did not provide (owner's request, 2026-12-28).
  await page.getByRole("button", { name: "Download the transcript" }).click();
  const [hindi] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download in हिन्दी (Hindi)" }).click()]);
  expect(hindi.suggestedFilename()).toMatch(/-transcript-hi\.txt$/);
  expect(await readFile(await hindi.path(), "utf8")).toContain("[0:00] पाठ में स्वागत है");
  // One that can't be made right now says so and shows the reviewed subtitles; choosing it again asks again.
  for (let n = 0; n < 2; n += 1) {
    const [asked] = await Promise.all([page.waitForResponse((r) => /captions\/.*language=bn/.test(r.url()) && !r.url().includes("saved=1")), page.getByLabel("Subtitles").selectOption("bn")]);
    expect(asked.status()).toBe(503);
    await expect(page.getByText("বাংলা (Bengali) captions are not ready yet, so English is shown.")).toBeVisible();
    await expect(transcript.getByText("This line was typed by the tutor")).toBeVisible();
    await expect(page.getByLabel("Subtitles")).toHaveValue("en");
  }
  // The home page lists it with its thumbnail, served publicly (a signed-out visitor sees it too).
  const guest = await browser.newPage();
  await guest.goto("/");
  const card = guest.getByRole("article").filter({ hasText: title });
  await expect(guest.getByRole("heading", { name: "Latest videos" })).toBeVisible();
  const thumb = card.locator("img");
  await expect(thumb).toHaveAttribute("src", /\/api\/v1\/thumbnails\//);
  await expect.poll(() => thumb.evaluate((img) => img.complete && img.naturalWidth)).toBe(1280);
  await guest.close();
  expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test("a course lesson plays after enrollment, and a stranger cannot stream it", async ({ page, request }) => {
  const errors = watchErrors(page);
  const courseId = await publishContent(courseBody("Media Course Python"));
  const lessons = (await (await request.get(`http://localhost:4000/api/v1/catalog/courses/${courseId}`)).json()).data.sections[0].lessons;
  expect(lessons.every((l) => l.videoId)).toBe(true);
  expect((await request.get(`http://localhost:4000/api/v1/media/${lessons[1].videoId}`)).status()).toBe(401); // not signed in

  await signIn(page, "student");
  await page.goto(`/courses/${courseId}`);
  await page.getByRole("button", { name: "Enroll for free" }).click();
  await expect(page.getByText("You're enrolled!")).toBeVisible();
  await page.goto(`/courses/${courseId}/learn/${lessons[1].id}`);
  await loaded(page);
  await expect(page.locator("video")).toHaveAttribute("src", new RegExp(lessons[1].videoId));
  await expect(page.getByText("This video has no subtitles yet.")).toBeVisible();
  // No AI key on the test server: AskTutor says so instead of inventing an answer (M6).
  await page.getByRole("tab", { name: "AskTutor" }).click();
  await expect(page.getByText(/AskTutor is not set up on this server yet/)).toBeVisible();
  await expect(page.locator("#asktutor").getByRole("button", { name: /Ask/ }).last()).toBeDisabled();
  await signOut(page);
  expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});
