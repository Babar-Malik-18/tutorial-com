"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { safeRedirectPath } from "@/lib/validation";
import { AccountRemoved } from "@/components/auth/AccountRemoved";
import { GOOGLE_FLOW_KEY } from "@/components/auth/GoogleButton";
import { Alert, Card } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";

/** Where Google returns the visitor: checks the state, hands the code to the API, and signs in. */
export function GoogleCallback() {
  const router = useRouter();
  const params = useSearchParams();
  const { signIn } = useSession();
  const [error, setError] = useState(null);
  const [removal, setRemoval] = useState(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // the code works once, so never send it twice
    started.current = true;
    const flow = JSON.parse(sessionStorage.getItem(GOOGLE_FLOW_KEY) ?? "null");
    sessionStorage.removeItem(GOOGLE_FLOW_KEY);
    const fail = (message) => Promise.resolve().then(() => setError(message));
    if (params.get("error")) return void fail(params.get("error") === "access_denied" ? "Google sign-in was cancelled." : "Google sign-in did not complete. Please try again.");
    const code = params.get("code");
    if (!code || !flow || params.get("state") !== flow.state) return void fail("This sign-in link is not valid any more. Please start again.");
    api.auth
      .signInWithGoogle({ code, verifier: flow.verifier })
      .then((user) => {
        signIn(user);
        router.replace(safeRedirectPath(flow.next, window.location.origin) ?? homePathFor(user));
      })
      .catch((e) => (e.code === "ACCOUNT_REMOVED" && e.details ? setRemoval(e.details) : setError(e.message || "Google sign-in did not complete. Please try again.")));
  }, [params, router, signIn]);

  if (removal) return <AccountRemoved removal={removal} onBack={() => router.replace("/login")} />;
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-headline-lg">Signing in with Google</h1>
      {error ? (
        <>
          <Alert tone="danger" className="mt-4">
            {error}
          </Alert>
          <Button href="/login" className="mt-6 w-full">
            Back to sign in
          </Button>
        </>
      ) : (
        <p className="mt-2 text-body-md text-muted" aria-live="polite">
          One moment while we finish signing you in…
        </p>
      )}
    </Card>
  );
}
