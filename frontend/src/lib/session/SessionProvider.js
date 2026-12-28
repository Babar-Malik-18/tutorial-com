"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { useEffect } from "react";
import { api, API_MODE } from "@/lib/api";
import { useIsClient, useStoredValue } from "@/lib/hooks";
import { writeKey } from "@/lib/storage/localStore";

/**
 * DEMO session (Phases 1–3). It is NOT secure: it lives in localStorage and has
 * no token. Phase 5 replaces it with the API's httpOnly-cookie session
 * (SRS M1-FE-2, M1-FE-5, NFR-11). Route guards are for UX only; the API
 * enforces access (M9-FE-4).
 */
const SESSION_KEY = "tutorial-com:session";
const NO_SESSION = null;
const NO_ACCOUNTS = [];
const NO_GRANTS = {};
const PULSE_MS = 8_000; // "has anything changed?": one small request, so news shows within seconds
const FULL_MS = 60_000; // everything the screens read, for the changes that no notification announces

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const session = useStoredValue(SESSION_KEY, NO_SESSION);
  const ready = useIsClient();

  // Pick up role changes (for example an approved Tutor application) without signing in again.
  const accounts = useStoredValue(api.auth.usersKey, NO_ACCOUNTS);
  const grants = useStoredValue(api.auth.grantsKey, NO_GRANTS);
  useEffect(() => {
    if (!session) return;
    const fresh = api.auth.findUser(session.user.id);
    // Demo (mock) only: an account that no longer exists, such as a staff account in the student-only public demo, is signed out.
    if (!fresh && API_MODE === "mock") {
      writeKey(SESSION_KEY, null);
      return;
    }
    if (fresh && (fresh.roles.join() !== session.user.roles.join() || fresh.tutorId !== session.user.tutorId || fresh.name !== session.user.name)) {
      writeKey(SESSION_KEY, { user: fresh, activeMode: fresh.roles.includes(session.activeMode) ? session.activeMode : "student" });
    }
  }, [session, accounts, grants]);

  // With the real API, mirror the server's data for the signed-in user and keep it fresh (no-op for the mock adapter).
  const sessionUser = session?.user ?? null;
  useEffect(() => {
    if (!sessionUser || !api.hydrate) return undefined;
    const inView = () => document.visibilityState !== "hidden"; // a tab in the background asks nothing, and catches up when it is opened
    let loadedAt = Date.now();
    const load = () => {
      loadedAt = Date.now();
      api.hydrate(sessionUser);
    };
    const pulse = () => inView() && api.pulse(sessionUser);
    const onReturn = () => {
      if (!inView()) return;
      pulse();
      if (Date.now() - loadedAt > FULL_MS) load();
    };
    pulse();
    load();
    const timers = [setInterval(pulse, PULSE_MS), setInterval(() => inView() && load(), FULL_MS)];
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      timers.forEach(clearInterval);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [sessionUser]);

  const signIn = useCallback((user) => {
    const activeMode = user.roles.includes("student") ? "student" : user.roles[0];
    writeKey(SESSION_KEY, { user, activeMode });
  }, []);

  const signOut = useCallback(() => writeKey(SESSION_KEY, null), []);

  /** Student ⇄ Tutor switch: a Tutor is also a Student (SRS M9-FE-4). */
  const switchMode = useCallback(
    (mode) => {
      if (session?.user.roles.includes(mode)) writeKey(SESSION_KEY, { ...session, activeMode: mode });
    },
    [session],
  );

  const value = useMemo(() => {
    const user = session?.user ?? null;
    return {
      ready,
      user,
      activeMode: session?.activeMode ?? null,
      hasRole: (role) => Boolean(user?.roles.includes(role)),
      signIn,
      signOut,
      switchMode,
    };
  }, [ready, session, signIn, signOut, switchMode]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}

/** Home route for each role after sign-in. */
export function homePathFor(user) {
  if (!user) return "/";
  if (user.roles.includes("admin")) return "/admin";
  if (user.roles.includes("checker")) return "/checker";
  return "/";
}
