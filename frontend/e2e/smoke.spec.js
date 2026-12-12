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
