import { ReportsManager } from "./ReportsManager";

export const metadata = { title: "Reports" };

/** Reported content (YouTube-like): sorted by severity; the Admin allows, warns the Tutor or removes (2026-12-13). */
export default function AdminReportsPage() {
  return <ReportsManager />;
}
