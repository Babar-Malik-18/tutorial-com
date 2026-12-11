import { PaymentsList } from "./PaymentsList";

export const metadata = { title: "Payments" };

/** Admin payments list, read-only (K08, M10-FE-2). */
export default function AdminPaymentsPage() {
  return <PaymentsList />;
}
