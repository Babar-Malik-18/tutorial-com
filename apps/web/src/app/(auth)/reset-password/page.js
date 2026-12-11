import { Suspense } from "react";
import { ResetPasswordForm } from "./ResetPasswordForm";
import { Skeleton } from "@/components/ui/display";

export const metadata = { title: "Set a new password", referrer: "no-referrer" };

/** Set new password and password updated (A06, A07): SRS M1-FE-3. */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
