import { Suspense } from "react";
import { RevertEmail } from "./RevertEmail";
import { Skeleton } from "@/components/ui/display";

export const metadata = { title: "Restore your email", referrer: "no-referrer" };

/** "This wasn't me" after an email change (M2-FE-4): restores the previous address from the link sent to it. */
export default function RevertEmailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full rounded-card" />}>
      <RevertEmail />
    </Suspense>
  );
}
