import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

const MOCK_LABEL = /^Demo payments$/;

test.describe("M10 access control", () => {
  test("guests are sent to sign in", async ({ page }) => {
    await page.goto("/admin/withdrawals");
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test("a Student cannot open Tutor or Admin finance screens", async ({ page }) => {
    await signIn(page, "student");
    for (const path of ["/studio/earnings", "/studio/withdrawals", "/studio/monetization"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "The Tutor Studio is for tutors" })).toBeVisible(); // explains how to apply
      await expect(page.getByRole("link", { name: "Apply to become a tutor" })).toBeVisible();
    }
    for (const path of ["/admin/withdrawals", "/admin/payments", "/admin/users"]) {
      await page.goto(path);
      await expect(page.getByText("You don't have access to this area")).toBeVisible();
    }
  });

  test("a Tutor cannot open Admin screens, and an Admin cannot open Tutor screens", async ({ page }) => {
    await signIn(page, "tutor");
    await page.goto("/admin/payments");
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await signIn(page, "admin");
    await page.goto("/studio/earnings");
    await expect(page.getByText("You don't have access to this area")).toBeVisible();
  });
});

test.describe("Tutor earnings and withdrawals", () => {
  test("earnings page is labeled as demo payments and lists only the tutor's payments", async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, "tutor");
    await page.goto("/studio/earnings");
    await expect(page.getByText(MOCK_LABEL)).toBeVisible();
    await expect(page.getByRole("heading", { name: /Monetization eligibility/ })).toBeVisible();
    await expect(page.getByText(/^(Eligible|Not yet eligible)$/).first()).toBeVisible();
    const table = page.getByRole("table", { name: "Payments on your courses" });
    await expect(table.getByText("Sample data").first()).toBeVisible();
    await expect(table.getByText("Java Object-Oriented Programming")).toHaveCount(0); // another tutor's course
    expect(errors).toEqual([]);
  });

  test("withdrawal form validates, then submits a Pending request", async ({ page }) => {
    await signIn(page, "tutor");
    await page.goto("/studio/withdrawals");
    await page.getByLabel(/Amount/).fill("10");
    await page.getByLabel(/Payout reference/).fill("Demo account");
    await page.getByRole("button", { name: "Submit request" }).click();
    await expect(page.getByText(/below the minimum/).first()).toBeVisible();
    await page.getByLabel(/Amount/).fill("60");
    await page.getByRole("button", { name: "Submit request" }).click();
    await expect(page.getByText(/is Pending/)).toBeVisible();
    await expect(page.getByRole("table", { name: "Your withdrawal requests" }).getByText("Pending")).toBeVisible();
    // The request survives a reload (persistence).
    await page.reload();
    await expect(page.getByRole("table", { name: "Your withdrawal requests" }).getByText("Pending")).toBeVisible();
  });
});

test.describe("Admin finance", () => {
  test("payments and users are read-only lists", async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, "admin");
    await page.goto("/admin/payments");
    await expect(page.getByText(MOCK_LABEL)).toBeVisible();
    await expect(page.getByRole("table", { name: "Payment transactions" })).toBeVisible();
    await expect(page.getByRole("button", { name: /refund|cancel|delete/i })).toHaveCount(0);
    await page.goto("/admin/users");
    const users = page.getByRole("table", { name: "Users" });
    await expect(users.getByText("Demo Student")).toBeVisible();
    await expect(users.getByText("Administrator", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /suspend|remove/i })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("withdrawal rejection needs a reason; approval records the decision only", async ({ page }) => {
    await signIn(page, "admin");
    await page.goto("/admin/withdrawals");
    await page.getByRole("button", { name: "Review" }).first().click();
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await expect(page.getByText("Choose a decision.")).toBeVisible();
    await page.getByLabel(/^Reject/).check();
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await expect(page.getByText(/Give the Tutor a reason/).first()).toBeVisible();
    await page.getByLabel(/^Approve/).check();
    await page.getByRole("button", { name: "Confirm decision" }).click();
    await expect(page.getByText(/no payout was made/)).toBeVisible();
  });
});

test("cross-role: tutor request is decided by the admin and the tutor sees the outcome", async ({ page }) => {
  await signIn(page, "tutor");
  await page.goto("/studio/withdrawals");
  await page.getByLabel(/Amount/).fill("75");
  await page.getByLabel(/Payout reference/).fill("Cross-role demo");
  await page.getByRole("button", { name: "Submit request" }).click();
  const ref = (await page.getByText(/Request WD-\d+ was submitted/).innerText()).match(/WD-\d+/)[0];

  // Switch to the Admin in the same browser profile (shared mock storage).
  await signOut(page);
  await signIn(page, "admin");
  await page.goto("/admin/withdrawals");
  const row = page.getByRole("row", { name: new RegExp(ref) });
  await row.getByRole("button", { name: "Review" }).click();
  await page.getByLabel(/^Reject/).check();
  await page.getByLabel(/Reason for the Tutor/).fill("Payout reference is unclear.");
  await page.getByRole("button", { name: "Confirm decision" }).click();
  await expect(page.getByText(new RegExp(`${ref} was rejected`))).toBeVisible();

  await signOut(page);
  await signIn(page, "tutor");
  await page.goto("/studio/withdrawals");
  const mine = page.getByRole("row", { name: new RegExp(ref) });
  await expect(mine.getByText("Rejected")).toBeVisible();
  await expect(mine.getByText("Payout reference is unclear.")).toBeVisible();
});
