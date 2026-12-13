import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

/*
 * Staff governance, reports, appeals and course ratings (owner's decisions, 2026-12-13; there is no super admin), on the
 * demo adapter. The demo has one Admin, a Content Checker, a Tutor and a Student.
 */

test("a Checker asks the Admin for a new password; the Admin warns by level and decides at 3 points", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "checker");
  await page.goto("/settings/account");
  await expect(page.getByRole("heading", { name: "Requests to the administrator" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Email me a code" })).toHaveCount(0); // no self-service password change
  await page.getByLabel("Why?").fill("I forgot my password after the holiday.");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText(/request was sent to the administrator/)).toBeVisible();
  await signOut(page);

  await signIn(page, "admin");
  await page.goto("/admin/checkers");
  const row = page.getByRole("row", { name: /Demo Content Checker/ });
  await expect(row).toContainText("/ 5");
  await row.getByRole("button", { name: "Give Demo Content Checker a warning" }).click();
  await page.getByLabel("Reason for the warning").fill("Missed the review deadline twice.");
  await page.getByRole("button", { name: "Give warning" }).click();
  await expect(page.getByText("Warning recorded (1 of 3 points)")).toBeVisible();
  await row.getByRole("button", { name: "Give Demo Content Checker a warning" }).click();
  await page.getByLabel(/^Serious warning/).check();
  await page.getByLabel("Reason for the warning").fill("Approved a lesson with wrong code examples.");
  await page.getByRole("button", { name: "Give warning" }).click();
  await expect(page.getByText(/3 warning points: decide on the Staff page/)).toBeVisible();
  await expect(row).toContainText("3 / 3 pts");
  await signOut(page);

  await signIn(page, "checker");
  await page.goto("/checker");
  await expect(page.getByRole("heading", { name: /Warnings/ })).toContainText("2 active");
  await expect(page.getByText("Serious warning").first()).toBeVisible();
  await expect(page.getByText("Approved a lesson with wrong code examples.")).toBeVisible();
  await signOut(page);

  await signIn(page, "admin");
  await page.goto("/admin/staff");
  await expect(page.getByText("Demo Content Checker has 3 warning points")).toBeVisible();
  await page.getByRole("tab", { name: /Requests/ }).click();
  const requests = page.getByRole("list", { name: "Staff requests" });
  await expect(requests).toContainText("New password");
  await requests.getByRole("listitem").filter({ hasText: "New password" }).getByRole("button", { name: "Mark as done" }).click();
  await expect(requests.getByRole("listitem").filter({ hasText: "New password" })).toContainText("Done");
  await page.getByRole("button", { name: "Decide now" }).click();
  const manage = page.getByRole("dialog", { name: "Demo Content Checker" });
  await manage.getByLabel("Reason for keeping them").fill("Workload was too high; agreed on a plan.");
  await manage.getByRole("button", { name: "Keep and clear warnings" }).click();
  await expect(page.getByText("Demo Content Checker's warnings were cleared.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("learners report content; the Admin removes it after reports and the Tutor appeals", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "student");
  await page.goto("/courses/modern-javascript-deep-dive");
  await page.getByRole("button", { name: /Report course/ }).click();
  await page.getByLabel("Spam or scam").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/Thank you/)).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: /Report course/ }).click();
  await page.getByLabel("Spam or scam").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/already reported/)).toBeVisible();
  await signOut(page);

  // The demo has few accounts, so the Tutor's published course gets its other reports directly in storage.
  await page.evaluate(() => {
    const at = new Date().toISOString();
    const reports = [...Array(6)].map((_, i) => ({ id: `rp-seed-${i}`, userId: `u-seed-${i}`, contentId: "sub-107", lessonId: null, reason: i % 2 ? "copyright" : "wrong", details: "", createdAt: at, reviewedAt: null }));
    localStorage.setItem("tutorial-com:mock-reports", JSON.stringify(reports));
    localStorage.setItem("tutorial-com:mock-moderation", JSON.stringify({ "sub-107": { contentId: "sub-107", type: "Course", title: "Python for Data Analysis with Pandas", tutorName: "Dr. Alan Smith", tutorId: "t-alan-smith", total: 6, pending: 6, lastReportAt: at } }));
  });
  await signIn(page, "admin");
  await page.goto("/admin/reports");
  await expect(page.getByRole("tab", { name: /Warning/ })).toContainText("1");
  await page.getByRole("button", { name: "Review reports for Python for Data Analysis with Pandas" }).click();
  await expect(page.getByRole("list", { name: "Recent reports" }).getByRole("listitem")).toHaveCount(6);
  await page.getByLabel("Reason for your decision").fill("Most lessons copy another course word for word.");
  await page.getByRole("button", { name: "Remove content" }).click();
  await expect(page.getByText(/Removed. The Tutor was told/)).toBeVisible();
  await signOut(page);

  await signIn(page, "tutor");
  await page.goto("/studio/content");
  await page.getByRole("button", { name: "Appeal the removal of Python for Data Analysis with Pandas" }).click();
  await page.getByLabel("Why should it come back?").fill("I recorded every lesson myself; the drafts are attached to my profile.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText("Your appeal was sent.", { exact: false })).toBeVisible();
  await signOut(page);

  await signIn(page, "admin");
  await page.goto("/admin/appeals");
  await expect(page.getByText("Appeal 1 of 2")).toBeVisible();
  await page.getByLabel("Reason for your decision").fill("The recordings show this is original work.");
  await page.getByRole("button", { name: "Restore content" }).click();
  await expect(page.getByText(/is back. The Tutor was told/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("a learner who finished a course rates it; everyone sees the average; the comment is private", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "student");
  // A finished enrollment (every lesson id the demo course could have).
  await page.evaluate(() => {
    const course = "modern-javascript-deep-dive";
    const ids = [];
    for (let s = 1; s <= 12; s += 1) for (let l = 1; l <= 20; l += 1) ids.push(`${course}-s${s}-l${l}`);
    localStorage.setItem("tutorial-com:learning:u-student", JSON.stringify({ enrollments: { [course]: { courseId: course, enrolledAt: new Date().toISOString(), completedLessonIds: ids, lastLessonId: null } }, payments: [] }));
  });
  await page.goto("/courses/modern-javascript-deep-dive");
  await expect(page.getByText("No ratings yet").first()).toBeVisible();
  await page.getByRole("button", { name: "Submit rating" }).click();
  await expect(page.getByText("Choose 1 to 5 stars.")).toBeVisible();
  await page.getByRole("radio", { name: "4 stars" }).check({ force: true });
  await page.getByLabel("Comment for the Tutor (optional)").fill("Great pace, needs more exercises.");
  await page.getByRole("button", { name: "Submit rating" }).click();
  await expect(page.getByText("Thank you for rating this course.")).toBeVisible();
  await expect(page.getByLabel("Rated 4.0 out of 5 by 1 learner").first()).toBeVisible();
  await signOut(page);

  // Another person sees the average but not the comment, which is only for the Tutor and the Admins.
  await signIn(page, "checker");
  await page.goto("/courses/modern-javascript-deep-dive");
  await expect(page.getByLabel("Rated 4.0 out of 5 by 1 learner").first()).toBeVisible();
  await expect(page.getByText("Great pace, needs more exercises.")).toHaveCount(0);
  expect(errors).toEqual([]);
});
