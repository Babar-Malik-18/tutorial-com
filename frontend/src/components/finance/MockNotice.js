import { api } from "@/lib/api";
import { Alert } from "@/components/ui/display";
import { MOCK_NOTE } from "@/lib/monetization";

/** Says plainly where the finance figures come from: no payment provider yet (real server), or demo data (M10 preamble). */
export function MockNotice({ children }) {
  if (api.payments.available === false) {
    // Real API without a payment provider: nothing is simulated, so say what is true instead of "demo".
    return (
      <Alert tone="info" title="Card payments are not switched on yet" className="mb-6">
        No payment provider is connected, so paid enrollments, earnings and withdrawals can&apos;t happen yet. They appear here as soon as payments are switched on.
        {children && <span className="mt-1 block">{children}</span>}
      </Alert>
    );
  }
  return (
    <Alert tone="info" title="Demo payments" className="mb-6">
      {MOCK_NOTE}
      {children && <span className="mt-1 block">{children}</span>}
    </Alert>
  );
}
