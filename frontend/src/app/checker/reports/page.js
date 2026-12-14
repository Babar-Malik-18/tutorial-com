import { CheckerReports } from "./CheckerReports";

export const metadata = { title: "Reports to review" };

/** Reported content the Admin forwarded for an opinion (owner's request, 2026-12-13). The Admin still decides. */
export default function CheckerReportsPage() {
  return <CheckerReports />;
}
