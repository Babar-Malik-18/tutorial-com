import { API_MODE } from "@/lib/api";

/** Shown while the frontend runs on mock data (Phases 1–3). */
export function DemoBanner() {
  if (API_MODE !== "mock") return null;
  return (
    <div className="bg-warning-bg px-4 py-1.5 text-center text-caption-md font-medium text-warning-fg">
      Demo mode: sample data only. Sign-in is simulated and not secure, and no real payments are made.
    </div>
  );
}
