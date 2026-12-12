import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

/** Every internal link shown on a role's main pages leads to a real page (no dead or placeholder routes). */
const START = {
  guest: ["/", "/explore", "/login", "/signup", "/courses/complete-python-masterclass"],
  student: ["/", "/dashboard", "/my-courses", "/profile", "/settings/profile", "/history", "/liked", "/playlists", "/asktutor", "/become-tutor", "/notifications"],
  tutor: ["/studio", "/studio/monetization", "/studio/content", "/studio/earnings", "/studio/withdrawals", "/studio/new"],
  checker: ["/checker", "/checker/queue", "/checker/history", "/checker/criteria"],
  admin: ["/admin", "/admin/approvals", "/admin/applications", "/admin/content", "/admin/users", "/admin/payments", "/admin/withdrawals", "/admin/settings"],
};

for (const [role, starts] of Object.entries(START)) {
  test(`${role}: every internal link resolves to a real page`, async ({ page }) => {
    if (role !== "guest") await signIn(page, role);
    const targets = new Set();
    for (const path of starts) {
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      const hrefs = await page.$$eval("a[href^='/']", (links) => links.map((a) => a.getAttribute("href")));
      hrefs.forEach((h) => targets.add(h.split("#")[0].split("?")[0] || "/"));
    }
    expect(targets.size).toBeGreaterThan(5);
    for (const path of [...targets].slice(0, 80)) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBeLessThan(400);
      await expect(page.getByText("This page could not be found"), path).toHaveCount(0);
    }
  });
}
