import { AppealsManager } from "./AppealsManager";

export const metadata = { title: "Appeals" };

/** Tutors' appeals against removals: Admins decide; the super admin forwards or skips (2026-12-13). */
export default function AdminAppealsPage() {
  return <AppealsManager />;
}
