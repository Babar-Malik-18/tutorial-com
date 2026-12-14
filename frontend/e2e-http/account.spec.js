import { expect, request as playwrightRequest, test } from "@playwright/test";
import { signOut, watchErrors } from "../e2e/helpers";

/** Changing the password while signed in (M2-FE-4) against the real API. A fresh user is registered, so the shared demo accounts are untouched. */
const API = "http://localhost:4000/api/v1/";
const OLD = "Old#Pass12345";
const NEW = "New#Pass67890";

async function registeredUser() {
  const email = `pw-${Date.now()}@example.test`;
  const api = await playwrightRequest.newContext({ baseURL: API });
  expect((await api.post("auth/register", { data: { name: "Password Tester", email, password: OLD } })).ok()).toBe(true);
  const { data } = await (await api.get(`dev/mailbox?email=${encodeURIComponent(email)}`)).json();
  const code = data.messages.find((m) => m.kind === "verify").code;
  expect((await api.post("auth/verify-email", { data: { email, code } })).ok()).toBe(true);
  await api.dispose();
  return email;
}
async function login(page, email, password) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
}

test("a signed-in user changes their password with a code from their email; the old one stops working", async ({ page }) => {
  const errors = watchErrors(page);
  const email = await registeredUser();
  await login(page, email, OLD);
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/settings/account");
  await expect(page.getByRole("heading", { name: "Change password" })).toBeVisible();

  await page.getByLabel(/^Current password/).fill("Wrong#Pass999");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText("That is not your current password.")).toBeVisible();

  await page.getByLabel(/^Current password/).fill(OLD);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText(/We sent a 6-digit code/)).toBeVisible();
  // No email service in tests: the server's development mailbox shows the code on the page.
  const code = (await page.getByText(/Your password change code:/).locator("strong").textContent()).trim();
  await page.getByLabel(/^Code from your email/).fill(code === "000000" ? "000001" : "000000");
  await page.getByLabel(/^New password/).fill(NEW);
  await page.getByLabel(/^Confirm new password/).fill(NEW);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That code is incorrect.")).toBeVisible();
  await page.getByLabel(/^Code from your email/).fill(code);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed.")).toBeVisible();

  await page.goto("/settings/activity");
  await expect(page.getByText("Changed password")).toBeVisible();
  await signOut(page);
  await login(page, email, OLD);
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await login(page, email, NEW);
  await expect(page).not.toHaveURL(/\/login/);
  expect(errors.filter((e) => !/401|400|Failed to load resource/.test(e))).toEqual([]);
});
