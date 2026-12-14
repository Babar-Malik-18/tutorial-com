import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

const COURSE = "/courses/modern-javascript-deep-dive";

test("chapters, shortcuts, follow, comment likes, autoplay setting, mini player, continue watching and recommendations", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "student");
  await page.goto(COURSE);
  await page.getByRole("button", { name: "Enroll for free" }).click();
  await page.getByRole("link", { name: /Start|Continue|Resume/ }).first().click();
  await expect(page).toHaveURL(/\/learn\//);

  // Chapters: marks on the seek bar and a Chapters tab that jumps to one
  await expect(page.getByTestId("chapter-mark").first()).toBeAttached();
  await page.getByRole("tab", { name: "Chapters" }).click();
  await page.getByRole("button", { name: /Worked example/ }).click();
  await expect(page.getByRole("button", { name: /Worked example/ })).toHaveAttribute("aria-current", "true");

  // "?" opens the keyboard shortcuts; Escape closes them
  await page.getByRole("region", { name: /Video player/ }).focus();
  await page.keyboard.press("?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toBeVisible();
  await expect(help).toContainText("Mini player");
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  // Autoplay can be turned off in the player settings
  await page.getByRole("button", { name: "Player settings" }).click();
  const autoplay = page.getByRole("switch", { name: /Autoplay next lesson/ });
  await expect(autoplay).toBeChecked();
  await autoplay.uncheck();
  await expect(autoplay).not.toBeChecked();
  await page.getByRole("button", { name: "Close settings" }).click();

  // Follow the Tutor
  await page.getByRole("button", { name: /^Follow Sara Khan/ }).click();
  await expect(page.getByRole("button", { name: /^Following Sara Khan/ })).toHaveAttribute("aria-pressed", "true");

  // Comment, like it, and only the Tutor can reply or pin (no buttons for a learner)
  await page.getByLabel("Add a comment").fill("Which chapter covers modules?");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByRole("heading", { name: "Comments (1)" })).toBeVisible();
  const like = page.getByRole("button", { name: /Like comment by/ }).first();
  await like.click();
  await expect(page.getByRole("button", { name: /Unlike comment by/ }).first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Reply" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pin" })).toHaveCount(0);

  // The mini player keeps the lesson going while browsing, and Expand returns to it
  const lessonUrl = page.url();
  await page.getByRole("button", { name: /^(Play|Pause)$/ }).first().click();
  await page.getByRole("button", { name: "Mini player" }).click();
  await expect(page).toHaveURL(/\/$/);
  const mini = page.getByRole("complementary", { name: "Mini player" });
  await expect(mini).toBeVisible();

  // Home: continue watching and recommendations from history
  await expect(page.getByRole("heading", { name: "Continue watching" })).toBeVisible();
  await expect(page.getByText(/Because you watched JavaScript lessons/)).toBeVisible();

  await mini.getByRole("link", { name: /Expand/ }).click();
  await expect(page).toHaveURL(lessonUrl);
  await expect(mini).toBeHidden();
  expect(errors).toEqual([]);
});

test("the Tutor replies to and pins a learner's comment", async ({ page }) => {
  const LESSON = "/courses/complete-python-masterclass/learn/complete-python-masterclass-s1-l1"; // a free preview of the demo Tutor's course
  await signIn(page, "student");
  await page.goto(LESSON);
  await page.getByLabel("Add a comment").fill("Does this work on Windows?");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByRole("heading", { name: "Comments (1)" })).toBeVisible(); // saved, not just typed
  await signOut(page);

  await signIn(page, "tutor");
  await page.goto(LESSON);
  await expect(page.getByText("Does this work on Windows?")).toBeVisible();
  await page.getByRole("button", { name: "Reply" }).first().click();
  await page.getByLabel(/^Reply to /).fill("Yes: install Python from python.org first.");
  await page.locator("form").filter({ has: page.getByLabel(/^Reply to /) }).getByRole("button", { name: "Reply", exact: true }).click();
  const replies = page.getByRole("list", { name: /^Replies to / });
  await expect(replies).toContainText("Yes: install Python from python.org first.");
  await expect(replies.getByLabel("Tutor")).toBeVisible();
  await page.getByRole("button", { name: "Pin" }).first().click();
  await expect(page.getByText("Pinned by the Tutor")).toBeVisible();
});
