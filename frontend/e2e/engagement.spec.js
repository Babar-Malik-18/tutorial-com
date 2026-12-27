import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "./helpers";

const LESSON = "/courses/modern-javascript-deep-dive/learn/modern-javascript-deep-dive-s1-l1";

test("student engagement: history, like, comment, playlist, notes, and AskTutor chat list", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "student");
  await page.goto("/history");
  await expect(page.getByText("No watch history yet")).toBeVisible();

  await page.goto(LESSON); // free preview lesson
  await expect(page.getByRole("button", { name: /^Like/ })).toBeVisible();
  await page.getByRole("button", { name: /^Like/ }).click();
  await expect(page.getByRole("button", { name: /^Liked/ })).toBeVisible();

  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Write a comment first.")).toBeVisible();
  await page.getByLabel("Add a comment").fill("Very clear explanation.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Very clear explanation.")).toBeVisible();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByText("Very clear explanation.")).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Notes" }).click()]);
  expect(download.suggestedFilename()).toMatch(/notes\.txt$/);

  // Save to… like YouTube: a tick per list, and a new list made right here gets the lesson too.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const saveTo = page.getByRole("dialog", { name: "Save to…" });
  await saveTo.getByLabel("Watch later").check();
  await expect(saveTo.getByLabel("Watch later")).toBeChecked();
  await saveTo.getByRole("button", { name: "Create new playlist" }).click();
  await saveTo.getByLabel("New playlist name").fill("Exam prep");
  await saveTo.getByRole("button", { name: "Create and save" }).click();
  await expect(saveTo.getByLabel("Exam prep")).toBeChecked();
  await saveTo.getByLabel("Exam prep").uncheck();
  await expect(saveTo.getByLabel("Exam prep")).not.toBeChecked();
  await expect(saveTo.getByLabel("Exam prep")).toBeEnabled();
  await saveTo.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  // Share: several destinations plus copy link
  await page.getByRole("button", { name: "Share" }).click();
  const share = page.getByRole("dialog", { name: "Share" });
  for (const target of ["WhatsApp", "Facebook", "X", "LinkedIn", "Email"]) await expect(share.getByRole("link", { name: target, exact: true })).toBeVisible();
  await expect(share.getByLabel("Link")).toHaveValue(/\/courses\/modern-javascript-deep-dive$/);
  await share.getByRole("button", { name: "Close dialog" }).click();

  // The course's lessons sit under the actions, more videos under the study panel
  await expect(page.getByRole("region", { name: "Course content" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "More videos" })).toBeVisible();

  // Playing a playlist keeps its queue on the page
  await page.goto("/playlists");
  await page.getByRole("link", { name: "Play all" }).first().click();
  await expect(page).toHaveURL(/\?list=/);
  await expect(page.getByRole("region", { name: /^Playlist:/ })).toBeVisible();
  await page.goto(LESSON);

  // AskTutor, then the chat list
  await page.getByRole("tab", { name: "AskTutor" }).click();
  await page.getByLabel("Your question").fill("What is a closure?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("list", { name: "Conversation" }).getByText("AskTutor", { exact: true })).toBeVisible();

  await page.goto("/history");
  await expect(page.getByRole("table", { name: "Watch history" }).getByRole("link").first()).toBeVisible();
  await page.goto("/liked");
  await expect(page.getByRole("table", { name: "Liked videos" }).getByRole("link").first()).toBeVisible();
  await page.goto("/playlists");
  await expect(page.getByRole("region", { name: "Watch later" }).getByRole("link").first()).toBeVisible();
  await page.getByLabel("New playlist name").fill("JS basics");
  await page.getByRole("button", { name: "Create playlist" }).click();
  await expect(page.getByRole("region", { name: "JS basics" })).toBeVisible();
  // AskTutor keeps the lesson chat with its course, like a project folder, next to general chats.
  await page.goto("/asktutor");
  const chats = page.getByRole("navigation", { name: "AskTutor chats" });
  await chats.getByRole("group").getByRole("button").first().click();
  await expect(page.getByRole("list", { name: "Messages" }).getByText("What is a closure?")).toBeVisible();
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByLabel("Your question").fill("Which course should I take to learn Python?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("list", { name: "Messages" }).getByRole("link").first()).toBeVisible(); // a suggested course, as a link
  await expect(chats.getByRole("button", { name: "Which course should I take to learn Python?", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("history, playlists and chats are private to the signed-in student", async ({ page }) => {
  await page.goto("/history");
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, "admin");
  await page.goto("/history");
  await expect(page.getByText("You don't have access to this area")).toBeVisible();
});

test("AskTutor replies in the chosen language and recommends resources; dashboard shows recent views", async ({ page }) => {
  await signIn(page, "student");
  await page.goto(LESSON);
  await page.getByRole("tab", { name: "AskTutor" }).click();
  await expect(page.getByRole("region", { name: "Recommended resources" })).toBeVisible();
  // Replies follow the subtitle language until the student picks another one in the chat.
  await page.getByLabel("Subtitles").selectOption("hi");
  await expect(page.getByLabel("Reply in")).toHaveValue("hi");
  await page.getByLabel("Reply in").selectOption("ur");
  await page.getByLabel("Subtitles").selectOption("zh");
  await expect(page.getByLabel("Reply in")).toHaveValue("ur");
  await page.getByLabel("Your question").fill("Explain this please");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/Sample reply language/)).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Recently viewed" })).toBeVisible();
});
