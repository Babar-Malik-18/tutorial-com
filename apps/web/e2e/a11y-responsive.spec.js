import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

const ROUTES = {
  tutor: ["/studio", "/studio/earnings", "/studio/withdrawals"],
  admin: ["/admin", "/admin/withdrawals", "/admin/payments", "/admin/users"],
  student: ["/", "/explore", "/dashboard", "/profile", "/notifications"],
};

for (const [role, paths] of Object.entries(ROUTES)) {
  test(`${role}: no serious axe violations and no horizontal page overflow at 360 px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await signIn(page, role);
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
