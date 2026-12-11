import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "../e2e/helpers";

/** The monetization policy is stored on the server (K12): what the Admin saves is what a Tutor sees, in another browser session. */
test("an Admin edits the monetization policy and a Tutor sees the saved values", async ({ page, browser }) => {
  const errors = watchErrors(page);
  await signIn(page, "admin");
  await page.goto("/admin/settings");
  await page.getByLabel(/^Qualified views for eligibility/).fill("1234");
  await page.getByRole("button", { name: "Save policy" }).click();
  await expect(page.getByText("Monetization policy saved.")).toBeVisible();

  const fresh = await browser.newContext(); // a brand-new browser: nothing is shared through localStorage
  const tutor = await fresh.newPage();
  await signIn(tutor, "tutor");
  await tutor.goto("/studio");
  await expect(tutor.getByText(/1\.2K qualified views/)).toBeVisible();
  await fresh.close();

  await page.getByRole("button", { name: "Restore provisional values" }).click();
  await expect(page.getByText("Restored the provisional values.")).toBeVisible();
  await signOut(page);
  expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test("the Admin's user list shows real accounts, and money screens show no invented records", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/admin/users");
  await expect(page.getByRole("cell", { name: "Demo Student", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Dr. Alan Smith", exact: true })).toBeVisible();
  await page.goto("/admin/payments");
  await expect(page.getByText("Payments are not connected yet")).toBeVisible();
  await expect(page.getByText("Sample data", { exact: true })).toHaveCount(0);
  await page.goto("/admin/withdrawals");
  await expect(page.getByText("WD-SAMPLE-0001")).toHaveCount(0); // the demo mode's sample withdrawals never appear with the real API
});
