"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { readKey, subscribe as subscribeStorage } from "@/lib/storage/localStore";

/**
 * Client-only React hooks over the service adapter. Kept out of lib/api so
 * Server Components can import the adapter without pulling in React hooks.
 */

const noopSubscribe = () => () => {};

/** True only after hydration on the client, for client-only checks like guards. */
export function useIsClient() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/** Reactive value of a localStorage key (fallback on the server). */
export function useStoredValue(key, fallback) {
  return useSyncExternalStore(
    subscribeStorage,
    () => readKey(key, fallback),
    () => fallback,
  );
}

const EMPTY_LEARNING = Object.freeze({ enrollments: {}, payments: [] });

/** The signed-in user's enrolments and payments (M5). */
export function useMyLearning(userId) {
  return useSyncExternalStore(
    api.subscribe,
    () => api.learning.getMyLearning(userId),
    () => EMPTY_LEARNING,
  );
}

const NO_SUBMISSIONS = Object.freeze([]);

/** Content submissions in the review workflow (M3). */
export function useSubmissions() {
  return useSyncExternalStore(
    api.subscribe,
    () => api.review.listSubmissions(),
    () => NO_SUBMISSIONS,
  );
}
