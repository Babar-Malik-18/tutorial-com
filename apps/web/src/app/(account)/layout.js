import { AccountShell } from "@/components/layout/AccountShell";

/** Profile, settings and notifications for every role (SRS M2, M9-FE-3). */
export default function AccountLayout({ children }) {
  return <AccountShell>{children}</AccountShell>;
}
