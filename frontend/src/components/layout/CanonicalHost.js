"use client";

import { useEffect } from "react";
import { BASE_URL } from "@/lib/api/http/remote";

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Local development guard. "localhost" and "127.0.0.1" are different sites to a browser, so when the page is opened on
 * one and the API is configured on the other, the API refuses the request (CORS) and its sign-in cookies are never sent.
 * Moving the page to the API's host name fixes both. It only acts on loopback addresses in http mode.
 */
export function CanonicalHost() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_API_MODE !== "http") return;
    const api = new URL(BASE_URL, window.location.href);
    const here = window.location.hostname;
    if (api.hostname !== here && LOOPBACK.includes(api.hostname) && LOOPBACK.includes(here)) {
      const target = new URL(window.location.href);
      target.hostname = api.hostname;
      window.location.replace(target.toString());
    }
  }, []);
  return null;
}
