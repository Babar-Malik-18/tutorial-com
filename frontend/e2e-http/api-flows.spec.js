import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "../e2e/helpers";
import { realWebm } from "./support";

const DESCRIPTION = "A short, clear walkthrough written for the end-to-end test suite of the platform.";

async function submitVideo(page, title) {
  await signIn(page, "tutor");
  await page.goto("/studio/new?type=video");
  await page.getByLabel(/Choose a video/).setInputFiles({ name: "lesson.webm", mimeType: "video/webm", buffer: await realWebm() });
  await expect(page.getByText("lesson.webm")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Description/).fill(DESCRIPTION);
  await page.getByLabel(/^Programming language/).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Submitted for review" })).toBeVisible();
  await signOut(page);
}

async function forward(page, title, checkerName = "Demo Content Checker") {
  await signIn(page, "admin");
  await page.goto("/admin/approvals");
  await page.getByRole("tab", { name: /Awaiting forwarding/ }).click();
  await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Forward to checker" }).click();
  const select = page.getByRole("dialog", { name: "Forward to Content Checker" }).getByLabel("Content Checker");
  await select.selectOption(await select.locator("option", { hasText: checkerName }).first().getAttribute("value"));
  await page.getByRole("button", { name: "Forward", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Forward to Content Checker" })).toHaveCount(0);
  await signOut(page);
}

async function checkerReview(page, title, recommendation, comments) {
  await signIn(page, "checker");
  await page.goto("/checker/queue");
  await page.getByRole("row", { name: new RegExp(title) }).getByRole("link", { name: "Review" }).click();
  await page.getByLabel(recommendation).check();
  if (String(recommendation).includes("approval")) await page.getByRole("button", { name: "Mark all as met" }).click(); // every criterion confirmed
  await page.getByLabel(/Comments for the administrator/).fill(comments);
  await page.getByRole("button", { name: "Send to administrator" }).click();
  await expect(page.getByText("Your recommendation was sent to the administrator.")).toBeVisible();
  await signOut(page);
}

test.describe("web against the real API (M1, M2, M3)", () => {
  test("a new user registers, reads the code from the server's development mailbox, verifies and signs in; password reset works the same way (M1-FE-1/3/6)", async ({ page }) => {
    const email = `real.user.${Date.now()}@example.com`;
    const PASSWORD = "Strong#Pass123";
    await page.goto("/signup");
    await page.getByLabel("Full name").fill("Real Api User");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByLabel("Confirm password").fill(PASSWORD);
    await page.getByLabel(/I agree to the Terms/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/verify-email/);
    await expect(page.getByText("Development mailbox: no email was sent")).toBeVisible();
    const code = (await page.locator("strong.font-mono").innerText()).trim();
    expect(code).toMatch(/^[0-9]{6}$/);
    await page.getByLabel("Verification code").fill(code);
    await page.getByRole("button", { name: "Verify email" }).click();
    // The API verifies the address but starts no session, so the user is sent to sign in once.
    await expect(page).toHaveURL(/login/);
    await expect(page.getByText("Email verified")).toBeVisible();
    await page.reload(); // a fresh document: the router keeps the previous page mounted but hidden
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page).not.toHaveURL(/login/);
    await signOut(page);

    // Password reset: the link comes from the same server mailbox and works once.
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: /send reset link/i }).click();
    await page.getByRole("link", { name: "Open the reset link" }).click();
    await expect(page).toHaveURL(/reset-password[?]token=/);
    const NEW_PASSWORD = "Another#Pass456";
    await page.getByLabel(/^New password/).fill(NEW_PASSWORD);
    await page.getByLabel(/^Confirm new password/).fill(NEW_PASSWORD);
    await page.getByRole("button", { name: /update password|reset password|save/i }).click();
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel(/^Password/).fill(NEW_PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page).not.toHaveURL(/login/);
  });

  test("sign-in uses the API: a wrong password is refused, the right one works, and the session survives a reload", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/login");
    await page.getByLabel("Email address").fill("student@demo.tutorial.com");
    await page.getByLabel(/^Password/).fill("Wrong#Pass123");
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
    await signIn(page, "student");
    await page.goto("/settings/profile");
    await expect(page.getByLabel("Full name")).toHaveValue("Demo Student");
    await page.reload();
    await expect(page.getByLabel("Full name")).toHaveValue("Demo Student"); // httpOnly cookie session, not localStorage trust
    expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
  });

  test("profile and settings are saved on the server and still there after signing out and back in", async ({ page }) => {
    await signIn(page, "student");
    await page.goto("/settings/profile");
    await page.getByLabel("Headline").fill("Studying software engineering");
    await page.getByLabel("Bio").fill("Saved through the API.");
    await page.getByRole("button", { name: /Save/ }).first().click();
    await expect(page.getByText("Profile saved.")).toBeVisible();
    await signOut(page);
    await signIn(page, "student");
    await page.goto("/settings/profile");
    await expect(page.getByLabel("Headline")).toHaveValue("Studying software engineering");
    await expect(page.getByLabel("Bio")).toHaveValue("Saved through the API.");
  });

  test("Tutor → Admin → Checker → Admin publishes, and the Tutor is notified", async ({ page }) => {
    const errors = watchErrors(page);
    const title = "API Publish Path";
    await submitVideo(page, title);
    await forward(page, title);
    await checkerReview(page, title, /^Recommend approval/, "Accurate and well structured for learners.");
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Decision needed/ }).click();
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Decide" }).click();
    await page.getByLabel(/^Publish/).check();
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Published/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    await signOut(page);
    await signIn(page, "tutor");
    await page.goto("/notifications");
    await expect(page.getByText(`“${title}” was published`)).toBeVisible();
    expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
  });

  test("after a Reject recommendation the Admin is warned before publishing and returns it with a note", async ({ page }) => {
    const title = "API Return Path";
    await submitVideo(page, title);
    await forward(page, title);
    await checkerReview(page, title, /^Recommend rejection/, "The audio is unclear in the second half.");
    await signIn(page, "admin");
    await page.goto("/admin/approvals");
    await page.getByRole("tab", { name: /Decision needed/ }).click();
    await page.getByRole("row", { name: new RegExp(title) }).getByRole("button", { name: "Decide" }).click();
    await page.getByLabel(/^Publish/).check();
    await expect(page.getByText(/recommended rejection.*direct decision/)).toBeVisible(); // allowed since 2026-12-12, with a warning
    await page.getByLabel(/^Return to tutor/).check();
    await page.getByLabel(/Note for the tutor/).fill("Please re-record the audio and resubmit.");
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await page.getByRole("tab", { name: /Returned/ }).click();
    await expect(page.getByRole("row", { name: new RegExp(title) })).toBeVisible();
    await signOut(page);
    await signIn(page, "tutor");
    await page.goto("/studio/content");
    await expect(page.getByRole("row", { name: new RegExp(title) }).getByRole("link", { name: "Revise" })).toBeVisible();
  });

  test("an unauthenticated visit to a role area is turned away and the API refuses direct calls", async ({ page, request }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
    expect((await request.get("http://localhost:4000/api/v1/content")).status()).toBe(401);
    await signIn(page, "student");
    await page.goto("/admin");
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
  });
});
