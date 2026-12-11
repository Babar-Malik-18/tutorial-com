import { SignupForm } from "./SignupForm";

export const metadata = { title: "Create account" };

/** Sign up (A01): SRS M1-FE-1. Email verification (A02, M1-FE-6) is added with the backend. */
export default function SignupPage() {
  return <SignupForm />;
}
