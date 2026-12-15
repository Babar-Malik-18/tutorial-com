import { expect } from "@playwright/test";

export const ACCOUNTS = {
  student: "student@demo.tutorial.com",
  tutor: "tutor@demo.tutorial.com",
  checker: "checker@demo.tutorial.com",
  admin: "admin@demo.tutorial.com",
};

/** Signs in through the real form. The demo sign-in accepts any password that passes validation. */
export async function signIn(page, role) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(ACCOUNTS[role]);
  await page.getByLabel(/^Password/).fill("Demo#Pass123");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

// WebKit reports a Next.js page prefetch (?_rsc=) that was cancelled by a navigation as
// "Fetch API cannot load … due to access control checks". It is same-origin and harmless; Chromium and Firefox log nothing.
const cancelledPrefetch = /\?_rsc=\S* due to access control checks\.$/;

/** Fails the test on any browser console error or uncaught page error. */
export function watchErrors(page) {
  const errors = [];
  const add = (text) => cancelledPrefetch.test(text) || errors.push(text);
  page.on("pageerror", (e) => add(e.message));
  page.on("console", (m) => m.type() === "error" && add(m.text()));
  return errors;
}

/** Signs out through the confirmation page and waits until the session has ended. */
export async function signOut(page) {
  await page.goto("/logout");
  // The button is server-rendered before hydration; retry the click until the session has ended.
  await expect(async () => {
    const button = page.getByRole("button", { name: "Sign out" });
    if (await button.isVisible()) await button.click();
    await expect(page).toHaveURL(/\/login/, { timeout: 1500 }); // sign-out redirects to sign-in
  }).toPass({ timeout: 15_000 });
}

/** Chooses a Content Checker by name in a select whose options read "Name (load/5)" (owner's decision, 2026-12-13). */
export async function chooseChecker(select, name) {
  const value = await select.locator("option", { hasText: name }).first().getAttribute("value");
  await select.selectOption(value);
}
