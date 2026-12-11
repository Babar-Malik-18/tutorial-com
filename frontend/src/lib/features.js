import { API_MODE } from "@/lib/api";

/**
 * Which features still run on sample or browser-only data. A feature that has no real service behind it must say
 * so where it appears (contextual notice), instead of a banner on every page. Update WIRED as each module goes live.
 * In mock mode (development and tests) nothing is real.
 */
const WIRED_IN_HTTP_MODE = new Set(["auth", "catalogue", "learning", "analytics"]); // keys below that read and write the real API

export const FEATURES = {
  catalogue: "These courses are sample data. Content that Tutors publish will appear here once the course catalogue service is connected.",
  learning: "Enrolment and progress are saved in this browser only, not on the server yet.",
  analytics: "These figures come from sample or browser-only data, not from server records yet.",
  auth: "Sign-in is simulated in this build and is not secure. Use the demo accounts on the sign-in page.",
};

export const isSimulated = (key) => API_MODE === "mock" || !WIRED_IN_HTTP_MODE.has(key);
