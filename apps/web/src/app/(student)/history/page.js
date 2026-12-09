import { RequireRole } from "@/components/layout/RequireRole";
import { WatchHistory } from "./WatchHistory";

export const metadata = { title: "Watch history" };

/** Watch history (C10): SRS M4-FE-4, M8-FE-7. Own history only. */
export default function HistoryPage() {
  return (
    <RequireRole roles={["student"]}>
      <WatchHistory />
    </RequireRole>
  );
}
