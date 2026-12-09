import { Alert } from "@/components/ui/display";
import { MOCK_NOTE, PROVISIONAL_NOTE } from "@/lib/monetization";

/** Labels the finance screens as mock features with provisional figures (SRS Module 10 preamble). */
export function MockNotice({ children }) {
  return (
    <Alert tone="warning" title="Demo feature with provisional figures" className="mb-6">
      {MOCK_NOTE} The threshold, revenue share and minimum withdrawal are working assumptions. {PROVISIONAL_NOTE} (SRS TBD-01, TBD-03).
      {children && <span className="block">{children}</span>}
    </Alert>
  );
}
