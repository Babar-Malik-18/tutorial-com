import { Suspense } from "react";
import { RequireRole } from "@/components/layout/RequireRole";
import { MyCourses } from "./MyCourses";
import { Skeleton } from "@/components/ui/display";

export const metadata = { title: "Your courses" };

/** Your Courses (D08): SRS M5-FE-2, M5-FE-4. */
export default function MyCoursesPage() {
  return (
    <RequireRole roles={["student"]}>
      <Suspense fallback={<Skeleton className="mx-auto h-96 w-full max-w-7xl" />}>
        <MyCourses />
      </Suspense>
    </RequireRole>
  );
}
