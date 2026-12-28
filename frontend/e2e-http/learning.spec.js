import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "../e2e/helpers";
import { apiAs, courseBody, publishContent } from "./support";

/** Enrollment, progress and engagement are stored on the server (M5-FE-1…3, M4-FE-2…4): a brand-new browser sees them after signing in. */
test.describe.configure({ mode: "serial" });

test.describe("learning and engagement use the real API", () => {
  let courseId;
  test.beforeAll(async () => {
    courseId = await publishContent(courseBody("Learning Flow Python"));
  });

  test("a student enrolls, completes a lesson, likes, comments and saves it; all of it is on the server", async ({ page, browser }) => {
    const errors = watchErrors(page);
    await signIn(page, "student");
    await page.goto(`/courses/${courseId}`);
    await expect(page.getByRole("heading", { name: "Learning Flow Python", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Enroll for free" }).click();
    await expect(page.getByText("You're enrolled!")).toBeVisible();
    await expect(page.getByText("0 of 2 lessons completed")).toBeVisible();

    await page.getByRole("link", { name: "Start course" }).click();
    await expect(page).toHaveURL(/\/learn\//);
    const firstLesson = page.url();
    await page.getByRole("button", { name: "Mark as completed and continue" }).click();
    await expect(page).not.toHaveURL(firstLesson); // saved, and the next lesson opened
    await page.goBack();

    // Like, comment and save to the default playlist on the first lesson.
    await page.goto(`/courses/${courseId}`);
    await expect(page.getByText("1 of 2 lessons completed")).toBeVisible();
    await page.getByRole("link", { name: /Open\s*: Welcome to the course/ }).click();
    await expect(page.getByRole("button", { name: /^Like · 0$/ })).toBeVisible();
    await page.getByRole("button", { name: /^Like · 0$/ }).click();
    await expect(page.getByRole("button", { name: /^Liked · 1$/ })).toBeVisible();
    await page.getByLabel("Add a comment").fill("Great first lesson");
    await page.getByRole("button", { name: "Post comment" }).click();
    // The posted comment, not the text box (which may still hold the words for a moment after posting).
    await expect(page.getByRole("paragraph").filter({ hasText: "Great first lesson" })).toBeVisible();
    await expect(page.getByLabel("Add a comment")).toHaveValue("");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await page.getByRole("dialog", { name: "Save to…" }).getByLabel("Watch later").check();
    await expect(page.getByRole("dialog", { name: "Save to…" }).getByLabel("Watch later")).toBeChecked();
    await page.getByRole("dialog", { name: "Save to…" }).getByRole("button", { name: "Done" }).click();

    // The server holds it: a brand-new browser (no localStorage, no cookies) signs in and sees everything.
    const fresh = await browser.newContext();
    const other = await fresh.newPage();
    await signIn(other, "student");
    await other.goto("/my-courses");
    await expect(other.getByText("Learning Flow Python").first()).toBeVisible();
    await other.goto(`/courses/${courseId}`);
    await expect(other.getByText("1 of 2 lessons completed")).toBeVisible();
    await other.goto("/history");
    await expect(other.getByText("Welcome to the course").first()).toBeVisible();
    await other.goto("/playlists");
    await expect(other.getByText("Welcome to the course").first()).toBeVisible();
    await other.goto("/liked");
    await expect(other.getByText("Welcome to the course").first()).toBeVisible();
    await fresh.close();

    // Finishing the last lesson moves the course to Completed courses, which the dashboard links to (M5-FE-4).
    await page.goto(`/courses/${courseId}`);
    await page.getByRole("link", { name: "Continue learning" }).click();
    await page.getByRole("button", { name: "Mark as completed", exact: true }).click();
    await expect(page.getByRole("button", { name: "Completed: mark as not done" })).toBeVisible();
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Completed courses" }).click();
    await expect(page.getByRole("region", { name: "Completed courses" }).getByRole("link", { name: "Learning Flow Python" })).toBeVisible();

    // The counters are real: one student, one view.
    const detail = await (await apiAs("student")).get(`/catalog/courses/${courseId}`);
    expect(detail.data.enrolledCount).toBe(1);
    expect(detail.data.views).toBeGreaterThanOrEqual(1);
    expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
  });

  test("another student's progress is separate, and a signed-out visitor cannot use the learning API", async ({ page, request }) => {
    expect((await request.get("http://localhost:4000/api/v1/learning")).status()).toBe(401);
    await signIn(page, "tutor"); // a second account: a Tutor is also a Student
    await page.goto(`/courses/${courseId}`);
    await expect(page.getByText(/lessons? completed/)).toHaveCount(0);
    await signOut(page);
  });

  test("a paid course cannot be bought: the checkout says payments are not enabled and enrolls nothing", async ({ page }) => {
    const paidId = await publishContent(courseBody("Learning Flow Paid", { priceMinor: 1999 }));
    await signIn(page, "student");
    await page.goto(`/checkout/${paidId}`);
    await expect(page.getByText("Card payments are not enabled yet")).toBeVisible();
    await expect(page.getByLabel(/card number/i)).toHaveCount(0);
    const mine = await (await apiAs("student")).get("/learning");
    expect(Object.keys(mine.data.enrollments)).not.toContain(paidId);
  });

  test("a student follows the Tutor and likes a comment; the Tutor replies and pins it; all of it is on the server", async ({ page }) => {
    const errors = watchErrors(page);
    const lessonId = (await (await apiAs("student")).get(`/catalog/courses/${courseId}`)).data.sections[0].lessons[0].id;
    const lesson = `/courses/${courseId}/learn/${lessonId}`;
    await signIn(page, "student");
    await page.goto(`/courses/${courseId}`);
    await page.getByRole("button", { name: /^Follow / }).click();
    await expect(page.getByRole("button", { name: /^Following / })).toHaveAttribute("aria-pressed", "true");
    await page.goto(lesson);
    await page.getByLabel("Add a comment").fill("Is there a cheat sheet?");
    await page.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByRole("paragraph").filter({ hasText: "Is there a cheat sheet?" })).toBeVisible();
    await page.getByRole("button", { name: /^Like comment by/ }).first().click();
    await expect(page.getByRole("button", { name: /^Unlike comment by/ }).first()).toHaveAttribute("aria-pressed", "true");
    await signOut(page);

    await signIn(page, "tutor");
    await page.goto(lesson);
    await expect(page.getByRole("paragraph").filter({ hasText: "Is there a cheat sheet?" })).toBeVisible();
    await page.getByRole("button", { name: "Reply" }).first().click();
    await page.getByLabel(/^Reply to /).fill("Yes, it is in the study notes.");
    await page.locator("form").filter({ has: page.getByLabel(/^Reply to /) }).getByRole("button", { name: "Reply", exact: true }).click();
    await expect(page.getByRole("list", { name: /^Replies to / }).first()).toContainText("Yes, it is in the study notes.");
    await page.getByRole("button", { name: "Pin" }).first().click();
    await expect(page.getByText("Pinned by the Tutor")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Pinned by the Tutor")).toBeVisible();
    await expect(page.getByRole("list", { name: /^Replies to / }).first()).toContainText("Yes, it is in the study notes.");
    expect(errors).toEqual([]);

    // The follower count is real, and the learner was told about the reply.
    const tutorId = (await (await apiAs("tutor")).get("/auth/me")).data.user.tutorId;
    expect((await (await apiAs("student")).get(`/catalog/tutors/${tutorId}`)).data.followers).toBeGreaterThanOrEqual(1);
    const notes = (await (await apiAs("student")).get("/notifications")).data.items;
    expect(notes.some((n) => /replied to your comment/.test(n.title))).toBe(true);
  });
});

test("the Admin removes a Tutor's account; the Tutor appeals from sign-in, and accepting it brings the content back", async ({ page, request }) => {
  const id = await publishContent(courseBody("Account Removal Python"));
  const isPublic = async () => (await request.get(`http://localhost:4000/api/v1/catalog/courses/${id}`)).ok();
  expect(await isPublic()).toBe(true);
  await signIn(page, "admin");
  await page.goto("/admin/content");
  await page.getByLabel("Search content").fill("Account Removal Python");
  await page.getByRole("row", { name: /Account Removal Python/ }).getByRole("link").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("listitem").filter({ hasText: "Account Removal Python" })).toContainText("Published");
  await dialog.getByLabel(/^Reason/).fill("Repeated copyright problems");
  await dialog.getByRole("button", { name: "Remove account" }).click();
  await expect(page.getByText(/the account is closed and their content is down/)).toBeVisible();
  expect(await isPublic()).toBe(false);
  await signOut(page);

  await page.getByLabel("Email address").fill("tutor@demo.tutorial.com");
  await page.getByLabel(/^Password/).fill("Demo#Pass123");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await expect(page.getByText("Repeated copyright problems")).toBeVisible();
  await page.getByLabel(/Why should your account come back/).fill("The lessons are my own work, here is proof.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText(/An administrator will decide/)).toBeVisible();

  await signIn(page, "admin");
  await page.goto("/admin/appeals");
  await page.getByLabel("Reason for your decision").fill("The proof is convincing.");
  await page.getByRole("button", { name: "Restore account and content" }).click();
  await expect(page.getByText(/account and content are back/)).toBeVisible();
  expect(await isPublic()).toBe(true);
  await signOut(page);
  await signIn(page, "tutor");
});

test("the Admin deletes removed content for good, with its video", async ({ page }) => {
  const title = `Delete For Good ${Date.now()}`;
  const id = await publishContent(courseBody(title));
  const tutor = await apiAs("tutor");
  const { videoId } = (await (await apiAs("admin")).get(`/catalog/courses/${id}`)).data.sections[0].lessons[0];
  await signIn(page, "admin");
  await page.goto("/admin/content");
  await page.getByLabel("Search content").fill(title);
  await page.getByRole("button", { name: `Remove ${title}` }).click();
  await page.getByLabel(/^Reason/).fill("Uploaded twice by mistake.");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  const row = page.getByRole("row", { name: new RegExp(title) });
  const videoStatus = async () => (await page.request.get(`/api/v1/media/${videoId}`)).status(); // as the signed-in Admin
  expect(await videoStatus()).toBe(200);
  await expect(row).toContainText(/Deletes on \d/);
  expect((await tutor.get("/content")).data.items.find((c) => c.id === id).deletesAt).toBeTruthy();
  await row.getByRole("button", { name: `Delete ${title} for good` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByText(`“${title}” was deleted for good.`)).toBeVisible();
  await expect(row).toHaveCount(0);
  expect((await tutor.get("/content")).data.items.some((c) => c.id === id)).toBe(false);
  expect(await videoStatus()).toBe(404);
});
