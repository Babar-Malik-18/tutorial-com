import { z } from "zod";
import { passwordIssues } from "./lib/password.js";
import { hashPassword } from "./lib/security.js";
import { User } from "./models/index.js";

const STAFF_ROLES = ["admin", "checker"];
const input = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  role: z.enum(STAFF_ROLES),
});

/**
 * Creates the first Admin or a Content Checker, in any environment including production (DOC-23a:
 * these accounts exist only by an Admin or by bootstrap, never by self-registration). It never overwrites an
 * existing account and the address is marked verified because an operator is creating it deliberately.
 */
export async function createStaffAccount({ name, email, role, password }) {
  const parsed = input.safeParse({ name, email, role });
  if (!parsed.success) throw new Error(`Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  const issues = passwordIssues(password ?? "");
  if (issues.length) throw new Error(`Password is too weak: it needs ${issues.join(", ")}`);
  if (await User.exists({ email: parsed.data.email })) throw new Error("An account with that email already exists; nothing was changed.");
  const user = await User.create({ name: parsed.data.name, email: parsed.data.email, roles: [parsed.data.role], passwordHash: await hashPassword(password), emailVerified: true });
  return { id: String(user._id), email: user.email, role: parsed.data.role };
}
