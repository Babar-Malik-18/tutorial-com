import { hashPassword } from "./lib/security.js";
import { User } from "./models/index.js";

/**
 * FICTIONAL demo accounts, matching the web mock adapter's demo users, plus a second Content Checker.
 * For local development and automated tests only: it refuses to run in production.
 * Admin and Checker accounts are created only by seeding or by an Admin (DOC-23a).
 */
export const DEMO_PASSWORD = "Demo#Pass123";
export const DEMO_USERS = [
  { name: "Demo Student", email: "student@demo.tutorial.com", roles: ["student"] },
  { name: "Dr. Alan Smith", email: "tutor@demo.tutorial.com", roles: ["student", "tutor"], tutorId: "t-alan-smith" },
  { name: "Demo Content Checker", email: "checker@demo.tutorial.com", roles: ["checker"] },
  { name: "Farah Iqbal", email: "farah@demo.tutorial.com", roles: ["checker"] },
  { name: "Demo Administrator", email: "admin@demo.tutorial.com", roles: ["admin"] },
];

export async function seedDemoUsers(env = process.env.NODE_ENV) {
  if (env === "production") throw new Error("Demo accounts are never created in production.");
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  for (const user of DEMO_USERS) {
    await User.updateOne({ email: user.email }, { $setOnInsert: { ...user, passwordHash, emailVerified: true } }, { upsert: true });
  }
  return DEMO_USERS.length;
}
