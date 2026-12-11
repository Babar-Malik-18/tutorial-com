/**
 * FICTIONAL demo accounts for the mock adapter. There are no passwords in this
 * file: the demo sign-in accepts any password that passes form validation.
 * Roles follow SRS Table 2.1; a Tutor also has the Student role (working
 * assumption D4).
 */
export const demoUsers = [
  { id: "u-student", name: "Demo Student", email: "student@demo.tutorial.com", roles: ["student"] },
  { id: "u-tutor", name: "Dr. Alan Smith", email: "tutor@demo.tutorial.com", roles: ["student", "tutor"], tutorId: "t-alan-smith" },
  { id: "u-checker", name: "Demo Content Checker", email: "checker@demo.tutorial.com", roles: ["checker"] },
  { id: "u-admin", name: "Demo Administrator", email: "admin@demo.tutorial.com", roles: ["admin"] },
];
