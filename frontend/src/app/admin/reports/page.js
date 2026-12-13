import { ReportsManager } from "./ReportsManager";

export const metadata = { title: "Reports" };

/** Reported content (YouTube-like): Admins allow or remove; the super admin forwards or skips (2026-12-13). */
export default function AdminReportsPage() {
  return <ReportsManager />;
}
