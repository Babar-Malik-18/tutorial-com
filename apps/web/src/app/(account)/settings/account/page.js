import { AccountInfo } from "./AccountInfo";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { PasswordSection } from "./PasswordSection";
import { SessionsSection } from "./SessionsSection";
import { DeleteAccountSection } from "./DeleteAccountSection";

export const metadata = { title: "Account" };

/** Account settings (G05): SRS M2-FE-4. Only settings the application supports are shown. */
export default function AccountPage() {
  return (
    <div className="flex flex-col gap-6">
      <AccountInfo />
      <PasswordSection form={<ChangePasswordForm />} />
      <SessionsSection />
      <DeleteAccountSection />
    </div>
  );
}
