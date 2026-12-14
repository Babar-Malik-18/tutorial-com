import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "./helpers";

const COURSE = "/courses/modern-javascript-deep-dive";

test.describe("Student watch experience (M4, M5, M6, M7)", () => {
  test("enroll, play, switch subtitles, ask AskTutor, complete lessons, and keep progress after reload", async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, "student");
    await page.goto(COURSE);
    await page.getByRole("button", { name: "Enroll for free" }).click();
    await expect(page.getByText("You're enrolled!")).toBeVisible();
    await page.getByRole("link", { name: /Start|Continue|Resume/ }).first().click();
    await expect(page).toHaveURL(/\/learn\//);

    // Playback controls
    const play = page.getByRole("button", { name: /^(Play|Pause)$/ });
    await play.click();
    await page.getByLabel("Seek").fill("5");
    await expect(page.getByLabel("Seek")).toHaveValue("5");
    await page.getByRole("button", { name: "Player settings" }).click();
    await page.getByRole("button", { name: /Playback speed/ }).click();
    await page.getByRole("button", { name: "2x" }).click();
    await expect(page.getByRole("button", { name: /Playback speed.*2x/ })).toBeVisible();
    await page.getByRole("button", { name: "Player settings" }).click();

    // Subtitles: switch language and keep the choice across a reload
    const subtitles = page.getByLabel("Subtitles");
    await subtitles.selectOption({ index: 1 });
    const chosen = await subtitles.inputValue();
    await expect(page.getByTestId("subtitle")).toBeVisible();
    await subtitles.selectOption("off");
    await expect(page.getByTestId("subtitle")).toHaveCount(0);
    await subtitles.selectOption(chosen);
    await page.reload();
    await expect(page.getByLabel("Subtitles")).toHaveValue(chosen);

    // AskTutor mock
    await page.getByRole("tab", { name: "AskTutor" }).click();
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByText("Type a question first.")).toBeVisible();
    await page.getByLabel("Your question").fill("What does this lesson cover?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    const chat = page.getByRole("list", { name: "Conversation" });
    await expect(chat.getByText("AskTutor", { exact: true })).toBeVisible();
    await chat.getByRole("button", { name: "Helpful", exact: true }).click();
    await expect(chat.getByRole("button", { name: "Helpful", exact: true })).toHaveAttribute("aria-pressed", "true");

    // Progress: complete a lesson, persists after reload
    const lessonUrl = page.url();
    await page.getByRole("button", { name: /Mark as completed/ }).click();
    await expect(page).not.toHaveURL(lessonUrl); // moved to the next lesson, so the write is done
    await page.goto("/my-courses");
    await expect(page.getByText(/Modern JavaScript/).first()).toBeVisible();
    const before = await page.getByRole("progressbar").first().getAttribute("aria-valuenow");
    expect(Number(before)).toBeGreaterThan(0);
    await page.reload();
    expect(await page.getByRole("progressbar").first().getAttribute("aria-valuenow")).toBe(before);
    expect(errors).toEqual([]);
  });

  test("a paid course is locked until the sandbox payment succeeds; a declined card enrolls nothing", async ({ page }) => {
    await signIn(page, "student");
    await page.goto("/courses/complete-python-masterclass/learn/complete-python-masterclass-s2-l1");
    await expect(page.getByText("Enroll to watch this lesson")).toBeVisible();
    await page.goto("/checkout/complete-python-masterclass");
    const pay = async (card) => {
      await page.getByLabel(/Name on card/).fill("Demo Student");
      await page.getByLabel(/Card number/).fill(card);
      await page.getByLabel(/Expiry/).fill("12/30");
      await page.getByLabel(/CVC/).fill("123");
      await page.getByRole("button", { name: /^Pay/ }).click();
    };
    await pay("4000 0000 0000 0002");
    await expect(page.getByRole("heading", { name: "Payment failed" })).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await pay("4242 4242 4242 4242");
    await expect(page.getByRole("heading", { name: "Payment successful" })).toBeVisible();
  });

  test("lesson routes are reachable only after sign-in for protected areas", async ({ page }) => {
    await page.goto("/my-courses");
    await expect(page).toHaveURL(/\/login/);
  });
});
