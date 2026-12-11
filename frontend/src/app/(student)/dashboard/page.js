import { RequireRole } from "@/components/layout/RequireRole";
import { StudentDashboard } from "./StudentDashboard";

export const metadata = { title: "Dashboard" };

/** Student dashboard (F01): SRS M9-FE-1, M9-FE-5. */
export default function DashboardPage() {
  return (
    <RequireRole roles={["student"]}>
      <StudentDashboard />
    </RequireRole>
  );
}
