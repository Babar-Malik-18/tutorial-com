import { LogoutConfirm } from "./LogoutConfirm";

export const metadata = { title: "Sign out" };

/** Log out confirmation (A08): SRS M1-FE-5. */
export default function LogoutPage() {
  return <LogoutConfirm />;
}
