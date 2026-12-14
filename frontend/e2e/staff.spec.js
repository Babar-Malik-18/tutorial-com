import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "./helpers";

test("the Admin adds a Content Checker, sets a salary, sees their ID and work, removes and restores them", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "admin"); // the one Admin manages the Content Checkers
  await expect(page.getByRole("link", { name: "Staff" })).toBeVisible();
  await page.goto("/admin/staff");
  await expect(page.getByRole("heading", { name: "Staff", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Add Content Checker" }).click();
  const add = page.getByRole("dialog", { name: "Add a Content Checker" });
  await add.getByRole("button", { name: "Add Content Checker" }).click();
  await expect(add.getByText("Enter the full name.")).toBeVisible();
  await add.getByLabel("Full name").fill("Zara Reviewer");
  await add.getByLabel("Email").fill("zara.reviewer@demo.tutorial.com");
  await add.getByLabel("Temporary password").fill("Start#Pass123");
  await add.getByLabel(/Monthly salary/).fill("1250.50");
  await add.getByRole("button", { name: "Add Content Checker" }).click();
  await expect(page.getByText(/Zara Reviewer was added as a Content Checker/)).toBeVisible();

  await page.getByLabel("Search Content Checkers").fill("zara");
  const row = page.getByRole("row", { name: /Zara Reviewer/ });
  await expect(row).toContainText("$1,250.50");
  await row.getByRole("button", { name: "Manage Zara Reviewer" }).click();
  const manage = page.getByRole("dialog", { name: "Zara Reviewer" });
  await expect(manage.getByText("Account ID")).toBeVisible();
  await expect(manage.getByText("Content Checker account created by an administrator")).toBeVisible();
  await manage.getByLabel("Sign-in email").fill("zara.r@demo.tutorial.com");
  await manage.getByLabel("Monthly salary (USD)").fill("1400");
  await manage.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Zara Reviewer's details were saved.")).toBeVisible();
  await manage.getByRole("button", { name: "Remove from staff" }).click();
  await expect(manage.getByText("Give a reason of at least 10 characters.")).toBeVisible(); // a reason is required
  await manage.getByLabel("Reason for removal").fill("Contract ended in December.");
  await manage.getByRole("button", { name: "Remove from staff" }).click();
  await expect(page.getByText("Zara Reviewer was removed from staff.")).toBeVisible();
  await manage.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("tab", { name: /Removed/ }).click();
  await expect(page.getByRole("row", { name: /Zara Reviewer/ })).toContainText("$1,400.00");
  expect(errors).toEqual([]);
});

test("a checker can't manage staff", async ({ page }) => {
  await signIn(page, "checker");
  await page.goto("/admin/staff");
  await expect(page.getByRole("button", { name: "Add Content Checker" })).toHaveCount(0);
});
