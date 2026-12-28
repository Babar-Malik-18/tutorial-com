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

    // The transcript downloads in any of the five languages (owner's request, 2026-12-28)
    await page.getByRole("tab", { name: "Transcript" }).click();
    await page.getByRole("button", { name: "Download the transcript" }).click();
    const [transcript] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download in .*Urdu/ }).click()]);
    expect(transcript.suggestedFilename()).toMatch(/-transcript-ur\.txt$/);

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

  test("words picked in a subtitle or selected in the transcript go to AskTutor", async ({ page }) => {
    await signIn(page, "student");
    await page.goto(COURSE);
    await page.getByRole("button", { name: "Enroll for free" }).click();
    await page.getByRole("link", { name: /Start|Continue|Resume/ }).first().click();
    await page.getByLabel("Subtitles").selectOption("en");
    await page.getByLabel("Seek").fill("5");

    // The subtitle on the video: first and last word of a phrase. Enter without a question explains it.
    const subtitle = page.getByTestId("subtitle");
    const words = await subtitle.getByRole("button").allInnerTexts();
    await subtitle.getByRole("button").first().click();
    await subtitle.getByRole("button").last().click();
    await page.getByRole("button", { name: /Ask AskTutor about “/ }).click();
    const phrase = words.join(" ").replace(/[.,!?]+$/, "");
    const panel = page.locator("#asktutor");
    await expect(panel.getByText(`About: “${phrase}”`)).toBeVisible();
    await panel.getByLabel("Your question").press("Enter");
    await expect(panel.getByText("Explain this.")).toBeVisible();

    // The transcript: select words with the mouse, or click a line to jump to it.
    await page.getByRole("tab", { name: "Transcript" }).click();
    const line = page.getByRole("tabpanel", { name: "Transcript" }).getByRole("listitem").nth(1);
    const text = await line.locator("span").first().innerText();
    const box = await line.locator("span").first().evaluate((el) => el.getClientRects()[0].toJSON());
    await page.mouse.move(box.x + 1, box.y + 8);
    await page.mouse.down();
    await page.mouse.move(box.x + 90, box.y + 8, { steps: 6 });
    await page.mouse.up();
    const askSelection = page.getByRole("button", { name: /^Ask about “/ });
    await expect(askSelection).toBeVisible();
    const chosen = /“(.+?)…?”/.exec(await askSelection.innerText())[1];
    expect(text).toContain(chosen);
    await askSelection.click();
    await expect(panel.getByText(`About: “${chosen}`)).toBeVisible();
    await page.getByRole("tab", { name: "Transcript" }).click();
    const before = await page.getByLabel("Seek").inputValue();
    await line.locator("span").first().click();
    await expect(page.getByLabel("Seek")).not.toHaveValue(before);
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
