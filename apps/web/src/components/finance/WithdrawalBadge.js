import { Badge } from "@/components/ui/display";

const TONES = { Pending: "warning", Approved: "success", Rejected: "danger" };

/** "Approved" records the Admin's decision only. It never says funds were sent (M10-FE-9). */
export function WithdrawalBadge({ status }) {
  return <Badge tone={TONES[status] ?? "neutral"}>{status}</Badge>;
}
