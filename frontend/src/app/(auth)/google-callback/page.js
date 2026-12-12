import { Suspense } from "react";
import { GoogleCallback } from "./GoogleCallback";
import { Skeleton } from "@/components/ui/display";

export const metadata = { title: "Signing in with Google" };

/** Google sends the visitor back here after they choose an account (sign in with Google, M1-FE-2). */
export default function GoogleCallbackPage() {
  return (
    <Suspense fallback={<Skeleton className="h-60 w-full rounded-card" />}>
      <GoogleCallback />
    </Suspense>
  );
}
