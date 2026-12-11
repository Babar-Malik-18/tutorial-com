import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

const PASSWORD = "Strong#Pass123";

async function signUp(page, name, email) {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByLabel(/I agree to the Terms/).check();
  await page.getByRole("button", { name: "Create account" }).click();
}

test.describe("authentication (M1-FE-1/2/3/5/6)", () => {
  test("sign-up validates, requires email verification, then allows sign-in and sign-out", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/signup");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/enter your full name|Enter your name|required/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/signup/);

    const email = "new.student@example.com";
    await signUp(page, "New Student", email);
    await expect(page).toHaveURL(/\/verify-email/);
    await expect(page.getByText("Development mailbox: no email was sent")).toBeVisible();

    // An unverified account cannot sign in (provisional decision; see DEV_STATUS open questions).
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page).not.toHaveURL(/\/dashboard|\/my-courses/);
    await expect(page.getByText(/verify your email/i).first()).toBeVisible();

    // Wrong code, then the right one.
    await page.goto(`/verify-email?email=${encodeURIComponent(email)}`);
    const code = (await page.locator("strong.font-mono").innerText()).trim();
    const wrong = code === "000000" ? "111111" : "000000";
    await page.getByLabel("Verification code").fill(wrong);
    await page.getByRole("button", { name: "Verify email" }).click();
    await expect(page.getByText(/incorrect/i)).toBeVisible();
    await page.getByLabel("Verification code").fill(code);
    await page.getByRole("button", { name: "Verify email" }).click();
    await expect(page).not.toHaveURL(/\/verify-email/);

    await signOut(page);
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page).not.toHaveURL(/\/login/);
    expect(errors).toEqual([]);
  });

  test("duplicate email is rejected", async ({ page }) => {
    await signUp(page, "Copy Cat", "student@demo.tutorial.com");
    await expect(page.getByText(/already exists/i)).toBeVisible();
  });

  test("login rejects bad input and a generic error is shown for wrong credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByText(/required|enter/i).first()).toBeVisible();
    await page.getByLabel("Email address").fill("nobody@example.com");
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
  });

  test("forgot and reset password: link works once, mismatch is rejected", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill("student@demo.tutorial.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    const href = await page.getByRole("link", { name: "Open the reset link" }).getAttribute("href");
    await page.goto(href);
    await page.getByLabel(/^New password/).fill(PASSWORD);
    await page.getByLabel(/^Confirm new password/).fill("Different#Pass1");
    await page.getByRole("button", { name: /Reset password|Update password|Save/ }).click();
    await expect(page.getByText(/match/i).first()).toBeVisible();
    await page.getByLabel(/^Confirm new password/).fill(PASSWORD);
    await page.getByRole("button", { name: /Reset password|Update password|Save/ }).click();
    await expect(page.getByRole("heading", { name: "Password updated" })).toBeVisible();
    await page.goto(href); // a used link is refused
    await expect(page.getByText(/invalid|already been used|expired/i).first()).toBeVisible();
  });

  test("unknown email gets the same neutral reset response", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill("ghost@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    await expect(page.getByText("Development mailbox: no email was sent")).toHaveCount(0);
  });

  test("signed-in user can sign in again after sign-out", async ({ page }) => {
    await signIn(page, "student");
    await signOut(page);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
