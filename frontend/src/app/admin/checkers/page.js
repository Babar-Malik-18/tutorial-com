import { CheckersManager } from "./CheckersManager";

export const metadata = { title: "Content Checkers" };

/** The Admin's view of the Content Checkers: workload (at most 5 each), warnings, and asking the super admin for more (2026-12-13). */
export default function AdminCheckersPage() {
  return <CheckersManager />;
}
