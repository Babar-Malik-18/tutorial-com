import { RequireRole } from "@/components/layout/RequireRole";
import { MyCourses } from "./MyCourses";

export const metadata = { title: "Your courses" };

/** Your Courses (D08): SRS M5-FE-2, M5-FE-4. */
export default function MyCoursesPage() {
  return (
    <RequireRole roles={["student"]}>
      <MyCourses />
    </RequireRole>
  );
}
