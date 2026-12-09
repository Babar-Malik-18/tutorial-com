"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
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

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const session = useStoredValue(SESSION_KEY, NO_SESSION);
  const ready = useIsClient();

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
