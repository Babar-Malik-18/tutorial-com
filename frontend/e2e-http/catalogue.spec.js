import { expect, test } from "@playwright/test";
import { watchErrors } from "../e2e/helpers";
import { apiAs, withFiles } from "./support";

const course = (title, over = {}) => ({
  type: "Course",
  title,
  description: "A real course created through the API for the catalog end-to-end test.",
  categoryId: "python",
  level: "Beginner",
  priceMinor: 0,
  sections: [{ title: "Getting started", lessons: [{ title: "Welcome to the course" }, { title: "Your first program" }] }],
  ...over,
});

test.describe("the catalog comes from the real API (M8, M5-FE-1)", () => {
  let ids;
  test.beforeAll(async () => {
    const tutor = await apiAs("tutor");
    const checker = await apiAs("checker");
    const admin = await apiAs("admin");
    const checkers = (await admin.get("/reviews/checkers")).data.items;
    const checkerId = checkers.find((c) => c.name === "Demo Content Checker").id;
    const publish = async (body) => {
      const sub = await tutor.post("/content", { ...(await withFiles(tutor, body)), submit: true });
      await admin.post(`/reviews/${sub.id}/assign`, { checkerId });
      await checker.post(`/reviews/${sub.id}/recommendation`, { recommendation: "Approve", comments: "Accurate and clear for learners." });
      await admin.post(`/reviews/${sub.id}/decision`, { decision: "Publish" });
      return sub.id;
    };
    ids = {
      free: await publish(course("Catalog Python Basics")),
      paid: await publish(course("Catalog Advanced Java", { categoryId: "java", level: "Advanced", priceMinor: 2999 })),
      draft: (await tutor.post("/content", course("Catalog Hidden Draft"))).id,
    };
  });

  test("Explore lists only published courses, with no sample data, and works without signing in", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/explore");
    await expect(page.getByRole("link", { name: "Catalog Python Basics" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toBeVisible();
    await expect(page.getByText("Catalog Hidden Draft")).toHaveCount(0);
    await expect(page.getByText("Complete Python Masterclass for Beginners")).toHaveCount(0); // the demo fixtures are never shown
    await expect(page.getByText("These courses are sample data")).toHaveCount(0);
    expect(errors.filter((e) => !/401|Failed to load resource/.test(e))).toEqual([]);
  });

  test("search, language, price and level filters run on the server", async ({ page }) => {
    await page.goto("/explore");
    await page.getByLabel("Search by keyword").fill("advanced java");
    await page.locator("#main").getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Python Basics" })).toHaveCount(0);
    await page.goto("/explore?q=zzzznothing");
    await expect(page.getByText("No results match your search")).toBeVisible();
    await page.goto("/explore?q=catalg%20advnced"); // misspelt
    await expect(page.getByText(/the spelling was corrected/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toBeVisible();
    await page.goto("/explore?q=catalog&duration=long"); // the test lessons are seconds long
    await expect(page.getByText("Nothing found for “catalog”")).toBeVisible();
    await page.goto("/explore?q=catalog&uploaded=hour");
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toBeVisible();
    await page.goto(`/explore?q=${"x".repeat(150)}`);
    await expect(page.getByText("No results match your search")).toBeVisible();
    await page.goto("/explore?category=python");
    await expect(page.getByRole("link", { name: "Catalog Python Basics" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toHaveCount(0);
    await page.goto("/explore?price=paid");
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Python Basics" })).toHaveCount(0);
    await page.goto("/explore?level=Beginner&q=catalog");
    await expect(page.getByRole("link", { name: "Catalog Python Basics" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Advanced Java" })).toHaveCount(0);
  });

  test("a course page loads from a direct link and shows the real curriculum, tutor and price", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/courses/${ids.paid}`);
    await expect(page.getByRole("heading", { name: "Catalog Advanced Java", level: 1 })).toBeVisible();
    await expect(page.getByText("Getting started").first()).toBeVisible();
    await expect(page.getByText("Welcome to the course").first()).toBeVisible();
    await expect(page.getByText("$29.99").first()).toBeVisible();
    await expect(page.getByText("Dr. Alan Smith").first()).toBeVisible();
    await page.goto(`/courses/${ids.draft}`);
    await expect(page.getByRole("heading", { name: "Course not found" })).toBeVisible(); // unpublished content is not public
    await page.goto("/courses/000000000000000000000000");
    await expect(page.getByRole("heading", { name: "Course not found" })).toBeVisible();
    expect(errors.filter((e) => !/401|404|Failed to load resource/.test(e))).toEqual([]);
  });

  test("Home shows the published courses and no longer says they are samples", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Trending now" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Catalog Python Basics" }).first()).toBeVisible();
    await expect(page.getByText("These courses are sample data")).toHaveCount(0);
  });
});
