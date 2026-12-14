import { AppealsManager } from "./AppealsManager";

export const metadata = { title: "Appeals" };

/** Tutors' appeals against removals: the Admin restores or keeps it removed (2026-12-13). */
export default function AdminAppealsPage() {
  return <AppealsManager />;
}
