import { API_MODE } from "@/lib/api";

/** Labels what is demo data. Mock mode is all sample data; API mode is real only for the wired modules. */
export function DemoBanner() {
  if (API_MODE === "mock") {
    return (
      <div className="bg-warning-bg px-4 py-1.5 text-center text-caption-md font-medium text-warning-fg">
        Demo mode: sample data only. Sign-in is simulated and not secure, and no real payments are made.
      </div>
    );
  }
  return (
    <div className="bg-warning-bg px-4 py-1.5 text-center text-caption-md font-medium text-warning-fg">
      Accounts, profiles and content review use the real API. Courses, learning progress, engagement, payments, AskTutor and video playback are still sample data. No real email, payment or AI service is connected.
    </div>
  );
}
