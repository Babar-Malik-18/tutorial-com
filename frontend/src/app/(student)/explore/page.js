import { Suspense } from "react";
import { ExploreResults } from "./ExploreResults";
import { Skeleton } from "@/components/ui/display";
import { InDevelopment } from "@/components/ui/InDevelopment";

export const metadata = { title: "Explore courses" };

/** Explore and search (B02, B03, B04): keyword search plus filters (M8-FE-1, M8-FE-4, M8-FE-6). */
export default function ExplorePage() {
  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-headline-lg">Explore courses</h1>
      <p className="mt-1 text-body-md text-muted">Verified programming courses, reviewed before publication.</p>
      <InDevelopment feature="catalogue" className="mt-4" />
      <Suspense fallback={<Skeleton className="mt-6 h-96 w-full" />}>
        <ExploreResults />
      </Suspense>
    </div>
  );
}
