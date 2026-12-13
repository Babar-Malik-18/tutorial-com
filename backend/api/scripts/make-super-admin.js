import mongoose from "mongoose";
import { loadConfig } from "../src/config.js";
import { promoteSuperAdmin } from "../src/bootstrap.js";

/**
 * Makes an existing Admin the super admin, who manages the Admin and Content Checker accounts. Usage, from backend/api:
 *   ACCOUNT_EMAIL=admin@example.com npm run make-super-admin
 */
const config = loadConfig();
await mongoose.connect(config.MONGODB_URI);
try {
  const result = await promoteSuperAdmin(process.env.ACCOUNT_EMAIL);
  console.log(result.changed ? `${result.email} is now the super admin.` : `${result.email} was already the super admin.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
