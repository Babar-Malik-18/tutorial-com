import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "./helpers";

/** Search on Explore (M8-FE-1, M8-FE-6) and the completed courses of a learner (M5-FE-2, M5-FE-4). */
const main = (page) => page.locator("#main");

test("search corrects a misspelling, counts every kind of result, filters by length and explains an empty result", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/explore?q=pythn");
  await expect(main(page).getByText(/for “python”\. Nothing matches “pythn”, so the spelling was corrected\./)).toBeVisible();
  await expect(main(page).getByRole("article").first()).toBeVisible();

  await main(page).getByLabel("Search by keyword").fill("alan python");
  await main(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=alan\+python/);
  await expect(main(page).getByText(/\d+ courses?.* found for “alan python”/)).toBeVisible();

  await page.goto("/explore?type=tutor&q=python"); // a Tutor is found by what they teach
  await expect(main(page).getByRole("region", { name: "Tutors" }).getByRole("link").first()).toBeVisible();

  await page.goto("/explore?q=zzzz");
  await expect(main(page).getByText("Nothing found for “zzzz”")).toBeVisible();
  await main(page).getByRole("button", { name: "Clear all filters" }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(main(page).getByRole("article").first()).toBeVisible();

  await main(page).getByRole("button", { name: /^Filters/ }).click();
  await main(page).getByRole("button", { name: "Under 4 minutes" }).click();
  await expect(page).toHaveURL(/duration=short/);
  await expect(main(page).getByText("Nothing found")).toBeVisible(); // every demo course is longer
  expect(errors).toEqual([]);
});

test("a finished course moves to Completed courses, which the dashboard links to", async ({ page }) => {
  await signIn(page, "student");
  const enroll = (finished) =>
    page.evaluate((done) => {
      const enrollment = (courseId, lessons) => ({ courseId, enrolledAt: new Date().toISOString(), completedLessonIds: lessons, lastLessonId: null });
      const all = [];
      for (let s = 1; s <= 12; s += 1) for (let l = 1; l <= 20; l += 1) all.push(`modern-javascript-deep-dive-s${s}-l${l}`); // every lesson id the course could have
      const enrollments = { "modern-javascript-deep-dive": enrollment("modern-javascript-deep-dive", done ? all : []), "python-data-analysis-pandas": enrollment("python-data-analysis-pandas", []) };
      localStorage.setItem("tutorial-com:learning:u-student", JSON.stringify({ enrollments, payments: [] }));
    }, finished);
  const done = main(page).getByRole("region", { name: "Completed courses" });
  await enroll(false);
  await page.goto("/my-courses");
  await expect(done.getByText("Finish every lesson of a course and it appears here.")).toBeVisible();
  await enroll(true);
  await page.reload();
  await expect(main(page).getByRole("region", { name: "In progress" }).getByRole("article")).toHaveCount(1);
  await expect(done.getByRole("article")).toHaveCount(1);

  await page.goto("/dashboard");
  await main(page).getByRole("link", { name: "Completed courses" }).click();
  await expect(page).toHaveURL(/\/my-courses\?tab=completed/);
  await expect(page.getByRole("tab", { name: /Completed/ })).toHaveAttribute("aria-selected", "true");
  await expect(done.getByRole("article")).toHaveCount(1);
  await expect(done.getByText(/Completed · \d+ lessons?/)).toBeVisible();
  await expect(done.locator('a[href^="/courses/modern-javascript-deep-dive/"]').first()).toBeVisible();
  await page.getByRole("tab", { name: /In progress/ }).click();
  await expect(page).toHaveURL(/tab=in-progress/);
  await expect(done).toHaveCount(0);
});

for (const [role, path] of [["student", "/dashboard"], ["tutor", "/studio"], ["checker", "/checker"], ["admin", "/admin"]]) {
  test(`the ${role} dashboard scrolls to its end with the mouse wheel, from the content and from the menu`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 480 });
    await signIn(page, role);
    await page.goto(path);
    await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
    for (const x of [800, 60]) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.mouse.move(x, 300);
      await expect
        .poll(async () => {
          await page.mouse.wheel(0, 800);
          return page.evaluate(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2 && window.scrollY > 0);
        })
        .toBe(true);
    }
  });
}
