import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const LEARN = "/courses/complete-python-masterclass/learn/complete-python-masterclass-s1-l1";
const ROUTES = {
  guest: ["/login", "/signup", "/forgot-password", "/explore", "/courses/complete-python-masterclass", "/checkout/complete-python-masterclass"],
  tutor: ["/studio", "/studio/monetization", "/studio/earnings", "/studio/withdrawals", "/studio/new", "/studio/new?type=video", "/studio/new?type=course", "/studio/content"],
  admin: ["/admin", "/admin/approvals", "/admin/applications", "/admin/withdrawals", "/admin/payments", "/admin/users", "/admin/content", "/admin/settings", "/admin/staff"],
  checker: ["/checker", "/checker/queue", "/checker/history", "/checker/criteria", "/checker/review/sub-103"],
  student: ["/", "/explore", "/dashboard", "/my-courses", LEARN, "/profile", "/settings/profile", "/settings/preferences", "/settings/privacy", "/settings/notifications", "/settings/activity", "/notifications", "/become-tutor", "/history", "/liked", "/playlists", "/asktutor"],
};

for (const [role, paths] of Object.entries(ROUTES)) {
  test(`${role}: no serious axe violations and no horizontal page overflow at 360 px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    if (role !== "guest") await signIn(page, role);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes[0].target}`), path).toEqual([]);
    }
  });
}
