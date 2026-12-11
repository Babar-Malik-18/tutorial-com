"use client";

import { useEffect } from "react";
import { api } from "@/lib/api";

const REFRESH_MS = 60_000;

/** Loads the public catalogue (M8) when the app opens, then keeps it fresh on a timer and when the tab regains focus. */
export function CatalogSync() {
  useEffect(() => {
    api.catalog.load();
    const timer = setInterval(() => api.catalog.load(), REFRESH_MS);
    const onFocus = () => api.catalog.load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return null;
}
