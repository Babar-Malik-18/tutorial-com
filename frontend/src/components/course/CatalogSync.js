"use client";

import { useEffect } from "react";
import { api } from "@/lib/api";

const REFRESH_MS = 30_000;

/**
 * Loads the public catalog (M8) when the app opens, then keeps it fresh on a timer and when the tab is opened again. Signed-in
 * users also hear about a change within seconds (api.pulse); this covers visitors.
 */
export function CatalogSync() {
  useEffect(() => {
    api.catalog.load();
    const load = () => document.visibilityState !== "hidden" && api.catalog.load();
    const timer = setInterval(load, REFRESH_MS);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return null;
}
