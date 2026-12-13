import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

const LEARN = "/courses/complete-python-masterclass/learn/complete-python-masterclass-s1-l1";
const ROUTES = {
  student: ["/", "/explore", "/dashboard", "/my-courses", "/courses/complete-python-masterclass", LEARN, "/profile", "/settings/profile", "/settings/preferences", "/settings/privacy", "/settings/notifications", "/settings/activity", "/notifications", "/become-tutor"],
  tutor: ["/studio", "/studio/monetization", "/studio/new", "/studio/earnings", "/studio/withdrawals"],
  checker: ["/checker", "/checker/queue", "/checker/history"],
  admin: ["/admin", "/admin/approvals", "/admin/applications", "/admin/withdrawals", "/admin/payments", "/admin/users"],
};

for (const [role, paths] of Object.entries(ROUTES)) {
  test(`${role}: key routes load without console errors`, async ({ page }) => {
    const errors = watchErrors(page);
    await signIn(page, role);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading").first(), path).toBeVisible();
      await expect(page.getByText("You don't have access to this area"), path).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test("sign-in with a wrong role route shows access denied, and sign-out ends the session", async ({ page }) => {
  await signIn(page, "checker");
  await page.goto("/admin");
  await expect(page.getByText("You don't have access to this area")).toBeVisible();
  await signOut(page);
  await page.goto("/checker");
  await expect(page).toHaveURL(/\/login/);
});

test("the desktop sidebar collapses to an icon rail and remembers it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/explore");
  const nav = page.locator("#desktop-sidebar");
  await page.getByRole("button", { name: "Collapse navigation" }).click();
  // 84 CSS px; the 90% page zoom (globals.css) can round it by a fraction of a pixel.
  await expect.poll(async () => Math.round(parseFloat(await nav.evaluate((el) => getComputedStyle(el).width)))).toBe(84);
  await expect(nav.getByRole("link", { name: "Explore" })).toBeVisible(); // still labeled, as a compact rail
  await page.reload();
  await expect(page.getByRole("button", { name: "Expand navigation" })).toBeVisible();
  await page.getByRole("button", { name: "Expand navigation" }).click();
  await expect(page.getByRole("button", { name: "Collapse navigation" })).toBeVisible();
});
