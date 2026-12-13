/**
 * FICTIONAL demo accounts for the mock adapter. There are no passwords in this
 * file: the demo sign-in accepts any password that passes form validation.
 * Roles follow SRS Table 2.1; a Tutor also has the Student role (working
 * assumption D4).
 */
const allDemoUsers = [
  { id: "u-student", name: "Demo Student", email: "student@demo.tutorial.com", roles: ["student"] },
  { id: "u-tutor", name: "Dr. Alan Smith", email: "tutor@demo.tutorial.com", roles: ["student", "tutor"], tutorId: "t-alan-smith" },
  { id: "u-checker", name: "Demo Content Checker", email: "checker@demo.tutorial.com", roles: ["checker"] },
  { id: "u-admin", name: "Demo Administrator", email: "admin@demo.tutorial.com", roles: ["admin"], superAdmin: true }, // the super admin: also manages staff
  { id: "u-ops", name: "Demo Moderator", email: "ops@demo.tutorial.com", roles: ["admin"] }, // a regular Admin: decides on reports and appeals
];

/**
 * The public demo (GitHub Pages) sets NEXT_PUBLIC_DEMO_STUDENT_ONLY=true: only the Student account can sign in there, so no
 * one browsing it can open the Tutor, Checker or Admin areas. Development and the test suites keep every role.
 */
export const STUDENT_ONLY_DEMO = process.env.NEXT_PUBLIC_DEMO_STUDENT_ONLY === "true";

export const demoUsers = STUDENT_ONLY_DEMO ? allDemoUsers.filter((u) => u.roles.every((role) => role === "student")) : allDemoUsers;
