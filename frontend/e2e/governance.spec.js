import { expect, test } from "@playwright/test";
import { signIn, signOut, watchErrors } from "./helpers";

/*
 * Staff governance, reports, appeals and course ratings (owner's decisions, 2026-12-13; there is no super admin), on the
 * demo adapter. The demo has one Admin, a Content Checker, a Tutor and a Student.
 */

test("a Checker asks the Admin for a new password; each warning is a point: Warning, Critical, Serious, then suspension", async ({ page }) => {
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
  const warn = async (reason, button = "Give warning") => {
    await row.getByRole("button", { name: "Give Demo Content Checker a warning" }).click();
    await page.getByLabel("Reason for the warning").fill(reason);
    await page.getByRole("button", { name: button }).click();
  };
  await warn("Missed the review deadline twice.");
  await expect(page.getByText("Warning recorded: Warning (1 of 4)")).toBeVisible();
  await warn("Approved a lesson with wrong code examples.");
  await expect(page.getByText("Warning recorded: Critical warning (2 of 4)")).toBeVisible();
  await warn("Ignored the review criteria on two courses.");
  await expect(row).toContainText("Serious warning · 3/4");
  await signOut(page);

  await signIn(page, "checker");
  await page.goto("/checker");
  await expect(page.getByRole("heading", { name: /Warnings/ })).toContainText("Serious warning");
  await expect(page.getByText("One more warning suspends your account.")).toBeVisible();
  await expect(page.getByText("Approved a lesson with wrong code examples.")).toBeVisible();
  await signOut(page);

  // The 4th warning suspends the Checker; removing one lifts it.
  await signIn(page, "admin");
  await page.goto("/admin/checkers");
  await warn("Shared a Tutor's private draft outside the platform.", "Warn and suspend");
  await expect(page.getByText(/4th warning recorded: the Checker is suspended/)).toBeVisible();
  await expect(row).toContainText("Suspended");
  await page.goto("/admin/staff");
  await expect(page.getByText("Demo Content Checker is suspended after 4 warnings")).toBeVisible();
  await page.getByRole("tab", { name: /Requests/ }).click();
  const requests = page.getByRole("list", { name: "Staff requests" });
  await expect(requests).toContainText("New password");
  await requests.getByRole("listitem").filter({ hasText: "New password" }).getByRole("button", { name: "Mark as done" }).click();
  await expect(requests.getByRole("listitem").filter({ hasText: "New password" })).toContainText("Done");
  await page.getByRole("button", { name: "Decide now" }).click();
  const manage = page.getByRole("dialog", { name: "Demo Content Checker" });
  await manage.getByLabel("Reason for removing warnings").fill("The draft was shared by the Tutor, not the Checker.");
  await manage.getByRole("button", { name: /Remove warning: Shared a Tutor/ }).click();
  await expect(page.getByText(/A warning was removed. Demo Content Checker is now at: Serious warning/)).toBeVisible();
  await signOut(page);
  await signIn(page, "checker"); // the suspension was lifted
  await expect(page).toHaveURL(/\/checker/);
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
  // Ask the Content Checker for an opinion first.
  await page.getByText("Ask a Content Checker for an opinion", { exact: true }).click();
  await page.getByLabel("Content Checker").selectOption({ index: 1 });
  await page.getByLabel("Note for the Checker (optional)").fill("Are these lessons copied?");
  await page.getByRole("button", { name: "Forward to Checker" }).click();
  await expect(page.getByText(/Sent to Demo Content Checker for an opinion/)).toBeVisible();
  await signOut(page);
  await signIn(page, "checker");
  await page.goto("/checker/reports");
  const item = page.getByRole("article", { name: "Python for Data Analysis with Pandas" });
  await expect(item).toContainText("Are these lessons copied?");
  await item.getByText("Remove it").click();
  await item.getByLabel("Why").fill("Lessons 2 to 5 match another course word for word.");
  await item.getByRole("button", { name: "Send opinion" }).click();
  await expect(page.getByText(/Your opinion on .* was sent/)).toBeVisible();
  await signOut(page);
  await signIn(page, "admin");
  await page.goto("/admin/reports");
  await expect(page.getByText(/recommends: Remove it/)).toBeVisible();
  await page.getByRole("button", { name: "Review reports for Python for Data Analysis with Pandas" }).click();
  await page.getByLabel("Reason for your decision").fill("Most lessons copy another course word for word.");
  await page.getByRole("button", { name: "Remove content" }).click();
  await expect(page.getByText(/Removed. The Tutor was told/)).toBeVisible();
  await signOut(page);

  await signIn(page, "tutor");
  await page.goto("/studio/content");
  const removed = page.getByRole("table", { name: "Content removed by an administrator" });
  await expect(removed).toContainText(/Deleted for good on \d/);
  await page.getByRole("button", { name: "Appeal the removal of Python for Data Analysis with Pandas" }).click();
  await page.getByLabel("Why should it come back?").fill("I recorded every lesson myself; the drafts are attached to my profile.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText("Your appeal was sent.", { exact: false })).toBeVisible();
  await expect(removed).not.toContainText("Deleted for good"); // kept while the appeal waits
  await signOut(page);

  await signIn(page, "admin");
  await page.goto("/admin/appeals");
  await expect(page.getByRole("tab", { name: /1st appeal/ })).toContainText("1");
  await expect(page.getByRole("tab", { name: /2nd appeal/ })).toContainText("0");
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
  // Click the star itself, as a person does (the radio is visually hidden).
  await page.locator("label").filter({ has: page.getByRole("radio", { name: "4 stars" }) }).click();
  await expect(page.getByRole("radio", { name: "4 stars" })).toBeChecked();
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
  await signOut(page);

  // The Admin ranks courses by rating, reads the comment and deletes it; the rating still counts.
  await signIn(page, "admin");
  await page.goto("/admin/rankings");
  const first = page.getByRole("row").nth(1);
  await expect(first).toContainText("#1");
  await expect(first).toContainText(/Modern JavaScript/);
  await first.getByRole("button", { name: /Ratings and comments for/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Great pace, needs more exercises.");
  await dialog.getByRole("button", { name: /Delete the comment by/ }).click();
  await dialog.getByLabel("Reason (the learner reads it)").fill("Moved to the course Q&A.");
  await dialog.getByRole("button", { name: "Delete comment", exact: true }).click();
  await expect(dialog).toContainText("Comment deleted by an administrator.");
  await expect(dialog.getByLabel("Rated 4.0 out of 5 by 1 learner")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("tab", { name: /Tutors/ }).click();
  await expect(page.getByRole("row").nth(1)).toContainText("#1");
  expect(errors).toEqual([]);
});

test("the Admin removes a Tutor's account with its content; the Tutor appeals from sign-in and gets both back", async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page, "admin");
  // Clicking the Tutor in All content opens their account with everything they made.
  await page.goto("/admin/content");
  const row = page.getByRole("row", { name: /Python for Data Analysis with Pandas/ });
  await row.getByRole("link", { name: "Dr. Alan Smith" }).click();
  const dialog = page.getByRole("dialog", { name: "Dr. Alan Smith" });
  const content = dialog.getByRole("region", { name: /Content by/ });
  const live = content.getByRole("listitem").filter({ hasText: "Python for Data Analysis with Pandas" });
  await expect(live).toContainText("Published");
  await dialog.getByRole("button", { name: "Remove account" }).click();
  await expect(dialog.getByText(/at least 5 characters/)).toBeVisible();
  await dialog.getByLabel(/^Reason/).fill("Repeated copyright problems");
  await dialog.getByRole("button", { name: "Remove account" }).click();
  await expect(page.getByText(/was removed: the account is closed and their content is down/)).toBeVisible();
  await page.getByRole("button", { name: "Dr. Alan Smith", exact: true }).click();
  await expect(live).toContainText("Removed");
  await signOut(page);

  await page.getByLabel("Email address").fill("tutor@demo.tutorial.com");
  await page.getByLabel(/^Password/).fill("Demo#Pass123");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await expect(page.getByRole("heading", { name: "Your account was removed" })).toBeVisible();
  await expect(page.getByText("Repeated copyright problems")).toBeVisible();
  await page.getByLabel(/Why should your account come back/).fill("The lessons are my own work, here is proof.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText(/An administrator will decide/)).toBeVisible();

  await signIn(page, "admin");
  await page.goto("/admin/appeals");
  await expect(page.getByText("Tutor account", { exact: true })).toBeVisible();
  await page.getByLabel("Reason for your decision").fill("The proof is convincing.");
  await page.getByRole("button", { name: "Restore account and content" }).click();
  await expect(page.getByText(/account and content are back/)).toBeVisible();
  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Dr. Alan Smith", exact: true }).click();
  await expect(live).toContainText("Published");
  await signOut(page);
  await signIn(page, "tutor"); // the account is open again
  expect(errors).toEqual([]);
});
