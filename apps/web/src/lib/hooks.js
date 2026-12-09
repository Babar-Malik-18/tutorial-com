"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";
import { POLICY_KEY, PROVISIONAL_POLICY } from "@/lib/monetization";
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

/** The monetization policy in force (provisional values unless the Admin edited them, K12). */
export const usePolicy = () => useStoredValue(POLICY_KEY, PROVISIONAL_POLICY);

const NONE = Object.freeze([]);
const useApiList = (read) => useSyncExternalStore(api.subscribe, read, () => NONE);

/** Finance reads (M10). Each read is role-checked in the adapter, so other roles get an empty list. */
export const useMyWithdrawals = (tutorId) => useApiList(() => api.withdrawals.listMine(tutorId));
export const useAllWithdrawals = (actor) => useApiList(() => api.withdrawals.listAll(actor));
export const useTutorPayments = (tutorId) => useApiList(() => api.payments.listForTutor(tutorId));
export const useAllPayments = (actor) => useApiList(() => api.payments.listAll(actor));
export const useAllUsers = (actor) => useApiList(() => api.users.list(actor));
