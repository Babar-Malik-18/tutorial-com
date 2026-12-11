import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata = { title: "Forgot password" };

/** Forgot password and reset link sent (A04, A05): SRS M1-FE-3. */
export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
