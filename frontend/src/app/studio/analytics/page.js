import { Suspense } from "react";
import { Skeleton } from "@/components/ui/display";
import { ContentAnalytics } from "./ContentAnalytics";

export const metadata = { title: "Content analytics" };

/** Analytics for one published video or course (M9-FE-2): /studio/analytics?id=… */
export default function ContentAnalyticsPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-6xl" />}>
      <ContentAnalytics />
    </Suspense>
  );
}
