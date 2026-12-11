import mongoose from "mongoose";
import { loadConfig } from "../src/config.js";
import { AuthToken, Session, User } from "../src/models/index.js";

/**
 * Changes an account's sign-in email directly in the database (M2-FE-4 done by an operator). Use it for accounts whose
 * address cannot receive the website's confirmation code, such as the fictional demo staff accounts.
 * Run it in your own terminal, from backend/api (PowerShell):
 *   $env:FROM_EMAIL="admin@demo.tutorial.com"; $env:TO_EMAIL="new-address@example.com"; npm run rename-account
 * The account's sessions end (it signs in again with the new email). Pending codes and links are cancelled.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const from = String(process.env.FROM_EMAIL ?? "").trim().toLowerCase();
const to = String(process.env.TO_EMAIL ?? "").trim().toLowerCase();

if (!EMAIL.test(from) || !EMAIL.test(to)) {
  console.error("Set FROM_EMAIL (the current address) and TO_EMAIL (the new one) to valid email addresses.");
  process.exit(1);
}
if (from === to) {
  console.error("FROM_EMAIL and TO_EMAIL are the same.");
  process.exit(1);
}

const config = loadConfig();
await mongoose.connect(config.MONGODB_URI);
try {
  const user = await User.findOne({ email: from });
  if (!user) throw new Error(`No account uses ${from}.`);
  if (await User.exists({ email: to })) throw new Error(`${to} is already used by another account.`);
  const now = new Date();
  // Atomic: only if the address is still the old one; a unique-index clash means someone took the new address meanwhile.
  const updated = await User.findOneAndUpdate({ _id: user._id, email: from }, { $set: { email: to }, $inc: { sessionVersion: 1 } }, { returnDocument: "after" }).catch((error) => {
    if (error?.code === 11000) throw new Error(`${to} is already used by another account.`);
    throw error;
  });
  if (!updated) throw new Error("The account changed while renaming; run the command again.");
  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: now, revokedReason: "ended" });
  await AuthToken.updateMany({ userId: user._id, usedAt: null }, { usedAt: now });
  console.log(`Done: ${from} now signs in as ${to}. Its password is unchanged.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
