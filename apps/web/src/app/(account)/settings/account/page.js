import { AccountInfo } from "./AccountInfo";

export const metadata = { title: "Account" };

/** Account settings (G05): SRS M2-FE-4. Only settings the application supports are shown. */
export default function AccountPage() {
  return <AccountInfo />;
}
