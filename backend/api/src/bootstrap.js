import { z } from "zod";
import { passwordIssues } from "./lib/password.js";
import { hashPassword } from "./lib/security.js";
import { User } from "./models/index.js";

const STAFF_ROLES = ["admin", "checker", "superadmin"];
const input = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(STAFF_ROLES),
});

/**
 * Creates the first Admin, the super admin (an Admin who manages the other staff), or a Content Checker, in any environment including production (DOC-23a:
 * these accounts exist only by an Admin or by bootstrap, never by self-registration). It never overwrites an
 * existing account and the address is marked verified because an operator is creating it deliberately.
 */
export async function createStaffAccount({ name, email, role, password }) {
  const parsed = input.safeParse({ name, email, role });
  if (!parsed.success) throw new Error(`Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  const issues = passwordIssues(password ?? "");
  if (issues.length) throw new Error(`Password is too weak: it needs ${issues.join(", ")}`);
  if (await User.exists({ email: parsed.data.email })) throw new Error("An account with that email already exists; nothing was changed.");
  const superAdmin = parsed.data.role === "superadmin";
  if (superAdmin && (await User.exists({ superAdmin: true }))) throw new Error("There is already a super admin; there can be only one. Nothing was changed.");
  const user = await User.create({ name: parsed.data.name, email: parsed.data.email, roles: [superAdmin ? "admin" : parsed.data.role], superAdmin, passwordHash: await hashPassword(password), emailVerified: true });
  return { id: String(user._id), email: user.email, role: parsed.data.role };
}

/** Makes an existing Admin the super admin (staff management). Nothing else about the account changes. */
export async function promoteSuperAdmin(email) {
  const address = String(email ?? "").trim().toLowerCase();
  const user = await User.findOne({ email: address });
  if (!user) throw new Error("No account uses that email; nothing was changed.");
  if (!user.roles.includes("admin")) throw new Error("Only an Admin account can become the super admin; nothing was changed.");
  if (user.superAdmin) return { email: user.email, changed: false };
  if (await User.exists({ superAdmin: true })) throw new Error("There is already a super admin; there can be only one. Nothing was changed.");
  await User.updateOne({ _id: user._id }, { superAdmin: true });
  return { email: user.email, changed: true };
}
