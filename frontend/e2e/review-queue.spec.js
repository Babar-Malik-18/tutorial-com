import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

// Owner's requests, 2026-12-15: course review progress, urgent work first, and where a Tutor's followers came from.
test("the Admin marks work urgent and sees course review progress; the Checker ticks lessons", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "admin");
  await page.goto("/admin/approvals");
  await page.getByRole("tab", { name: /Awaiting forwarding/ }).click();
  const table = page.getByRole("table", { name: "Content approvals" });
  // The oldest waiting item is suggested first; marking another urgent puts it on top.
  await expect(table.getByRole("row", { name: /Building REST APIs/ }).getByText("Suggested next")).toBeVisible();
  await table.getByRole("button", { name: "Mark C++ Move Semantics Explained as urgent" }).click();
  await expect(table.getByRole("button", { name: "Unmark C++ Move Semantics Explained as urgent" })).toHaveAttribute("aria-pressed", "true");
  const urgentRow = table.getByRole("row", { name: /C\+\+ Move Semantics/ });
  await expect(urgentRow.getByText("Urgent", { exact: true }).first()).toBeVisible();
  await expect(urgentRow.getByText("Suggested next")).toBeVisible();

  await page.getByRole("tab", { name: /With checker/ }).click();
  await expect(table.getByText("0/2 lessons reviewed")).toBeVisible();
  await signOut(page);

  await signIn(page, "checker");
  await page.goto("/checker/review/sub-103");
  const lessons = page.getByRole("region", { name: "Lessons reviewed" });
  await lessons.getByLabel("1. Your first test").check();
  await expect(lessons.getByLabel("1. Your first test")).toBeChecked();
  await expect(lessons.getByLabel("1. Your first test")).toBeEnabled(); // saved
  await expect(lessons.getByText("1/2", { exact: true })).toBeVisible();
  await page.goto("/checker/queue");
  await expect(page.getByText("Course · 1/2 lessons")).toBeVisible();
  await signOut(page);

  await signIn(page, "admin");
  await page.goto("/admin/approvals");
  await page.getByRole("tab", { name: /With checker/ }).click();
  await expect(page.getByRole("table", { name: "Content approvals" }).getByText("1/2 lessons reviewed")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a Tutor sees which course brought a follower", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "student");
  await page.goto("/courses/complete-python-masterclass");
  await page.getByRole("button", { name: /^Follow Dr\. Alan Smith/ }).click();
  await expect(page.getByRole("button", { name: /^Following Dr\. Alan Smith/ })).toBeVisible();
  await signOut(page);
  await signIn(page, "tutor");
  await page.goto("/studio/followers");
  const sources = page.getByRole("table", { name: "Where your followers came from" });
  await expect(sources.getByRole("link", { name: "Complete Python Masterclass for Beginners" })).toBeVisible();
  await expect(sources.getByRole("cell", { name: "100%" })).toBeVisible();
  expect(errors).toEqual([]);
});
