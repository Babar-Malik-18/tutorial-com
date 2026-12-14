import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";

/** Tutor profiles, tutor search and search suggestions (G11, M8-FE-1), as a guest. */
test("a guest finds a tutor through suggestions and Explore, and opens their profile from a course card", async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");

  const box = page.getByRole("combobox", { name: "Search courses, videos and tutors" });
  await box.fill("alan");
  const option = page.getByRole("option", { name: /^Dr\. Alan Smith/ }); // the Tutor first; their courses follow "by Dr. Alan Smith"
  await expect(option).toBeVisible();
  await box.press("ArrowDown");
  await expect(page.getByRole("option", { selected: true })).toBeVisible();
  await box.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);

  await box.fill("python");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/explore\?q=python/);

  await page.goto("/explore?q=alan");
  const tutors = page.getByRole("region", { name: "Tutors" });
  await tutors.getByRole("link", { name: "Dr. Alan Smith" }).click();
  await expect(page).toHaveURL(/\/tutors\/t-alan-smith/);
  await expect(page.getByRole("heading", { level: 1, name: "Dr. Alan Smith" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Courses/ })).toHaveAttribute("aria-selected", "true"); // the demo tutor has courses but no videos
  await expect(page.getByRole("tabpanel").getByRole("article").first()).toBeVisible();

  await page.goto("/explore");
  await page.getByRole("article").first().getByRole("link").nth(1).click();
  await expect(page).toHaveURL(/\/tutors\//);
  expect(errors).toEqual([]);
});
