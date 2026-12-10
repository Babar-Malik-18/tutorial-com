import { api } from "@/lib/api";
import { Alert } from "@/components/ui/display";
import { MOCK_NOTE, PROVISIONAL_NOTE } from "@/lib/monetization";

/** Labels the finance screens as mock features with provisional figures (SRS Module 10 preamble). */
export function MockNotice({ children }) {
  if (api.payments.available === false) {
    // Real API without a payment provider: nothing is simulated, so say what is true instead of "demo".
    return (
      <Alert tone="info" title="Payments are not connected yet" className="mb-6">
        No payment provider is configured, so no payment, earning or withdrawal can exist yet and none is shown. The threshold, revenue share and minimum withdrawal are working assumptions. {PROVISIONAL_NOTE} (SRS TBD-01, TBD-03).
      </Alert>
    );
  }
  return (
    <Alert tone="warning" title="Demo feature with provisional figures" className="mb-6">
      {MOCK_NOTE} The threshold, revenue share and minimum withdrawal are working assumptions. {PROVISIONAL_NOTE} (SRS TBD-01, TBD-03).
      {children && <span className="block">{children}</span>}
    </Alert>
  );
}
