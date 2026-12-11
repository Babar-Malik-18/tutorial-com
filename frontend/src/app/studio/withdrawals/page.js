import { WithdrawalsView } from "./WithdrawalsView";

export const metadata = { title: "Withdrawals" };

/** Tutor withdrawal request and status list (I03, I04, M10-FE-8). */
export default function WithdrawalsPage() {
  return <WithdrawalsView />;
}
