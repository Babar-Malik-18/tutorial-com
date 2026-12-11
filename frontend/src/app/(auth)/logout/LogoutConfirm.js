"use client";

import { useState } from "react";
import { withBasePath } from "@/lib/basePath";
import { LogOut } from "lucide-react";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Alert, Card, Skeleton } from "@/components/ui/display";

export function LogoutConfirm() {
  const { ready, user, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!ready) return <Skeleton className="h-64 w-full rounded-card" />;

  if (!user) {
    return (
      <Card className="p-6 text-center sm:p-8">
        <h1 className="text-headline-lg">You&apos;re signed out</h1>
        <Button href="/login" className="mt-6 w-full">
          Sign in
        </Button>
      </Card>
    );
  }

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.auth.logout(user.id);
      signOut(); // the session is cleared only after the server confirms (M1-FE-5)
      // A full page load, not a client-side transition: it cannot hang on a slow route, and it drops every page the
      // previous user's browser had cached in memory.
      window.location.replace(withBasePath("/login?signedOut=1"));
    } catch (e) {
      setError(e.message || "We couldn't end your session. You are still signed in; please try again.");
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 text-center sm:p-8">
      <LogOut className="mx-auto size-9 text-primary" aria-hidden="true" />
      <h1 className="mt-3 text-headline-lg">Sign out?</h1>
      <p className="mt-1 text-body-md text-muted">
        You&apos;re signed in as <strong className="text-ink">{user.email}</strong>.
      </p>
      {error && (
        <Alert tone="danger" className="mt-4 text-start">
          {error}
        </Alert>
      )}
      <div className="mt-6 flex flex-col gap-2">
        <Button size="lg" loading={busy} onClick={confirm}>
          Sign out
        </Button>
        <Button variant="secondary" href={homePathFor(user)}>
          Stay signed in
        </Button>
      </div>
    </Card>
  );
}
