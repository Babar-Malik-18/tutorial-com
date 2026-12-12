import { expect, test } from "@playwright/test";
import { signIn, watchErrors } from "../e2e/helpers";
import { apiAs, courseBody, publishContent } from "./support";

/** Tutor profiles, suggestions and editing published content against the real API (G11, M8-FE-1, M3-FE-8). */
test.describe.configure({ mode: "serial" });

let courseId;
test.beforeAll(async () => {
  courseId = await publishContent(courseBody("Discovery Pandas Basics"));
});

test("a guest picks a suggestion, then opens the Tutor's profile from the course page", async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByRole("combobox", { name: "Search courses, videos and tutors" }).fill("discovery pandas");
  await page.getByRole("option", { name: /Discovery Pandas Basics/ }).click();
  await expect(page).toHaveURL(new RegExp(`/courses/${courseId}`));

  const tutor = (await (await apiAs("student")).get(`/catalog/courses/${courseId}`)).data.tutor;
  await page.getByRole("link", { name: tutor.name }).first().click();
  await expect(page).toHaveURL(new RegExp(`/tutors/${tutor.id}`));
  await expect(page.getByRole("heading", { level: 1, name: tutor.name })).toBeVisible();
  await page.getByRole("tab", { name: /Courses/ }).click();
  await expect(page.getByRole("tabpanel").getByRole("link", { name: "Discovery Pandas Basics" })).toBeVisible();

  await page.goto(`/explore?q=${encodeURIComponent(tutor.name)}`);
  await expect(page.getByRole("region", { name: "Tutors" }).getByRole("link", { name: tutor.name })).toBeVisible();
  expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
});

test("a Tutor edits published content: it opens as a revision while the live course stays up", async ({ page }) => {
  await signIn(page, "tutor");
  await page.goto("/studio/content");
  await page.getByRole("button", { name: "Edit Discovery Pandas Basics" }).click();
  await expect(page).toHaveURL(/\/studio\/new\?draft=/);
  await expect(page.getByText(/Editing published content/)).toBeVisible();
  const live = await (await apiAs("student")).get(`/catalog/courses/${courseId}`);
  expect(live.data.title).toBe("Discovery Pandas Basics");
});
