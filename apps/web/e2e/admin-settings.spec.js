import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

test.describe("System settings and review criteria (K12, J04)", () => {
  test("Admin edits the monetization policy; invalid values are refused; the Tutor sees the change; restoring works", async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, "admin");
    await page.goto("/admin/settings");
    await expect(page.getByText("Pending supervisor approval").first()).toBeVisible();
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
    await page.getByRole("button", { name: "Restore provisional values" }).click();
    await expect(page.getByLabel("Tutor share (%)")).toHaveValue("70");
    await expect(page.getByText("Restored the provisional values.")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Checker sees the proposed review criteria, labelled as pending approval; other roles are refused", async ({ page }) => {
    await signIn(page, "checker");
    await page.goto("/checker/criteria");
    await expect(page.getByRole("heading", { name: "Review criteria" })).toBeVisible();
    await expect(page.getByText("Proposed, pending supervisor approval")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Technical accuracy" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Documented decision" })).toBeVisible();
    await page.goto("/admin/settings");
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
  });

  test("Admin can open a read-only user detail", async ({ page }) => {
    await signIn(page, "admin");
    await page.goto("/admin/users");
    await page.getByRole("button", { name: /View details for Demo Student/ }).click();
    await expect(page.getByRole("dialog", { name: "User details" })).toContainText("student@demo.tutorial.com");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
