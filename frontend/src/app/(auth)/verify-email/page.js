import { Suspense } from "react";
import { VerifyEmailForm } from "./VerifyEmailForm";
import { Skeleton } from "@/components/ui/display";

export const metadata = { title: "Verify your email" };

/** Verify email (A02): SRS M1-FE-6. */
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
      <VerifyEmailForm />
    </Suspense>
  );
}
