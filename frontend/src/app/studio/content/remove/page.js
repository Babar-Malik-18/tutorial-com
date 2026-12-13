import { Suspense } from "react";
import { Skeleton } from "@/components/ui/display";
import { RemoveContent } from "./RemoveContent";

export const metadata = { title: "Remove content" };

/** Delete confirmation (H14): SRS M3-FE-6. The id comes from the query string, so the page needs no build-time ids. */
export default function RemoveContentPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-64 max-w-2xl rounded-card" />}>
      <RemoveContent />
    </Suspense>
  );
}
