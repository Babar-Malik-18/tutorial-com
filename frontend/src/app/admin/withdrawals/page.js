import { WithdrawalQueue } from "./WithdrawalQueue";

export const metadata = { title: "Withdrawals" };

/** Admin withdrawal queue (K09, M10-FE-9). */
export default function AdminWithdrawalsPage() {
  return <WithdrawalQueue />;
}
