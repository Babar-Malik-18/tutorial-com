import { mockApi } from "./mock";
import { httpApi } from "./http";

/**
 * Service adapter entry point. UI code imports `api` and never imports mock
 * data directly, so switching NEXT_PUBLIC_API_MODE from "mock" to "http"
 * (Phase 5) needs no page changes.
 */
export const API_MODE = process.env.NEXT_PUBLIC_API_MODE === "http" ? "http" : "mock";

export const api = API_MODE === "http" ? httpApi : mockApi;
