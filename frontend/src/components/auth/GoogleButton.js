"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export const GOOGLE_FLOW_KEY = "tutorial-com:google-flow";

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomString = (size) => base64url(crypto.getRandomValues(new Uint8Array(size)));

/** Google's "G" mark, drawn inline so no third-party image is loaded. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/**
 * "Continue with Google" (OpenID Connect with PKCE). Shown only when the server has Google sign-in set up. The PKCE verifier
 * and a random state stay in this tab's sessionStorage; /google-callback checks the state and hands the code to the API.
 */
export function GoogleButton({ next, label = "Continue with Google" }) {
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    api.auth.googleConfig?.().then((c) => current && setConfig(c));
    return () => {
      current = false;
    };
  }, []);
  if (!config?.enabled) return null;

  const start = async () => {
    setBusy(true);
    const verifier = randomString(48);
    const state = randomString(24);
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
    sessionStorage.setItem(GOOGLE_FLOW_KEY, JSON.stringify({ verifier, state, next: next ?? null }));
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    Object.entries({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: "code", scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" }).forEach(([k, v]) => url.searchParams.set(k, v));
    window.location.assign(url.toString());
  };

  return (
    <>
      <div className="my-5 flex items-center gap-3 text-caption-md text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <button type="button" onClick={start} disabled={busy} className="flex h-11 w-full items-center justify-center gap-3 rounded-control border border-line bg-surface text-body-md font-semibold text-ink transition-colors hover:bg-neutral-bg disabled:opacity-60">
        <GoogleMark /> {busy ? "Opening Google…" : label}
      </button>
    </>
  );
}
