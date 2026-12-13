import mongoose from "mongoose";
import { loadConfig } from "../src/config.js";
import { createStaffAccount } from "../src/bootstrap.js";

/**
 * Creates the first Admin, the super admin, or a Content Checker. Usage, from backend/api:
 *   ACCOUNT_ROLE=admin|superadmin|checker ACCOUNT_NAME="Full Name" ACCOUNT_EMAIL=you@example.com ACCOUNT_PASSWORD='...' npm run create-account
 * To make an existing Admin the super admin instead: ACCOUNT_EMAIL=admin@example.com npm run make-super-admin
 * The password is read from the environment only and is never printed.
 */
const config = loadConfig();
const { ACCOUNT_ROLE, ACCOUNT_NAME, ACCOUNT_EMAIL, ACCOUNT_PASSWORD } = process.env;
await mongoose.connect(config.MONGODB_URI);
try {
  const made = await createStaffAccount({ name: ACCOUNT_NAME, email: ACCOUNT_EMAIL, role: ACCOUNT_ROLE, password: ACCOUNT_PASSWORD });
  console.log(`Created ${made.role} account ${made.email}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
