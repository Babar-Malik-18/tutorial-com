import { CheckersManager } from "./CheckersManager";

export const metadata = { title: "Content Checkers" };

/** The Admin's view of the Content Checkers: workload (at most 5 each) and warnings by level (2026-12-13). */
export default function AdminCheckersPage() {
  return <CheckersManager />;
}
