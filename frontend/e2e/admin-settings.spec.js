import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

test.describe("System settings and review criteria (K12, J04)", () => {
  test("Admin edits the monetization policy; invalid values are refused; the Tutor sees the change; restoring works", async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, "admin");
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { name: "Monetization policy" })).toBeVisible();
    await page.getByLabel("Tutor share (%)").fill("150");
    await page.getByRole("button", { name: "Save policy" }).click();
    await expect(page.getByText("Enter a whole percentage between 0 and 100.")).toBeVisible();
    await page.getByLabel("Tutor share (%)").fill("60");
    await page.getByLabel("Qualified views for eligibility").fill("1200");
    await page.getByLabel("Minimum withdrawal (USD)").fill("75");
    await page.getByRole("button", { name: "Save policy" }).click();
    await expect(page.getByText(/Monetization policy saved/)).toBeVisible();
    await signOut(page);

    await signIn(page, "tutor");
    await page.goto("/studio/earnings");
    await expect(page.getByText(/1.2K/).first()).toBeVisible();
    await expect(page.getByText(/60%/).first()).toBeVisible();
    await page.goto("/studio/withdrawals");
    await expect(page.getByText(/\$75\.00/).first()).toBeVisible();
    await signOut(page);

    await signIn(page, "admin");
    await page.goto("/admin/settings");
    await expect(page.getByLabel("Tutor share (%)")).toHaveValue("60");
    await page.getByRole("button", { name: "Restore defaults" }).click();
    await expect(page.getByLabel("Tutor share (%)")).toHaveValue("70");
    await expect(page.getByText("Restored the default terms.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Checker sees the review criteria; other roles are refused", async ({ page }) => {
    await signIn(page, "checker");
    await page.goto("/checker/criteria");
    await expect(page.getByRole("heading", { name: "Review criteria" })).toBeVisible();
    await expect(page.getByText("Pending supervisor approval")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Technical accuracy" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Privacy and safety" })).toBeVisible();
    await page.goto("/admin/settings");
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
  });

  test("Admin searches users, suspends one with a reason, and reactivates them (K07)", async ({ page }) => {
    await signIn(page, "admin");
    await page.goto("/admin/users");
    await page.getByLabel("Search users").fill("demo student");
    await expect(page.getByRole("table", { name: "Users" }).getByRole("row")).toHaveCount(2); // header + one match
    await page.getByRole("button", { name: "Manage Demo Student" }).click();
    const dialog = page.getByRole("dialog", { name: "Demo Student" });
    await expect(dialog).toContainText("student@demo.tutorial.com");
    await dialog.getByRole("button", { name: "Suspend account" }).click();
    await expect(dialog.getByText(/at least 5 characters/)).toBeVisible(); // a reason is required
    await dialog.getByLabel(/Reason for suspension/).fill("Repeated spam in lesson comments");
    await dialog.getByRole("button", { name: "Suspend account" }).click();
    await expect(page.getByText("Demo Student was suspended and signed out everywhere.")).toBeVisible();
    await page.getByLabel("Search users").fill("");
    await page.getByLabel("Status").selectOption("suspended");
    await expect(page.getByRole("table", { name: "Users" }).getByText("Demo Student")).toBeVisible();
    await page.getByRole("button", { name: "Manage Demo Student" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reactivate account" }).click();
    await expect(page.getByText("Demo Student was reactivated and can sign in again.")).toBeVisible();
    await page.getByRole("button", { name: "Clear" }).click();
    await page.getByRole("button", { name: "Manage Demo Administrator" }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: /Suspend account/ })).toHaveCount(0); // Admins cannot be suspended
  });
});
