import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { Skeleton } from "@/components/ui/display";

export const metadata = { title: "Sign in" };

/** Login (A03): SRS M1-FE-2. */
export default function LoginPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
      <LoginForm />
    </Suspense>
  );
}
