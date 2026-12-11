"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Alert, Card } from "@/components/ui/display";

export function RevertEmail() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState("ready"); // ready | done
  const [restored, setRestored] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const restore = async () => {
    setBusy(true);
    setError(null);
    try {
      setRestored(await api.auth.revertEmail(token));
      setState("done");
    } catch (e) {
      setError(e.message || "The email could not be restored. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (state === "done") {
    return (
      <Card className="p-6 text-center sm:p-8">
        <CheckCircle2 className="mx-auto size-10 text-success-fg" aria-hidden="true" />
        <h1 className="mt-3 text-headline-lg">Your email is restored</h1>
        <p className="mt-2 text-body-md text-muted">
          Your account uses <strong className="text-ink">{restored}</strong> again and every device was signed out. We sent a password reset link to that address: choose a new password before you sign in.
        </p>
        <Button href="/login" className="mt-5 w-full">
          Go to sign in
        </Button>
      </Card>
    );
  }
  return (
    <Card className="p-6 sm:p-8">
      <ShieldAlert className="size-10 text-warning-fg" aria-hidden="true" />
      <h1 className="mt-3 text-headline-lg">Didn&apos;t change your email?</h1>
      <p className="mt-2 text-body-md text-muted">This puts your previous email address back on your account, signs out everyone using it and sends you a link to choose a new password.</p>
      {!token && (
        <Alert tone="danger" className="mt-4">
          This link is incomplete. Open the link from the email again.
        </Alert>
      )}
      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}
      {!api.auth.revertEmail ? (
        <Alert tone="info" className="mt-4">
          This isn&apos;t available in the demo.
        </Alert>
      ) : (
        <Button className="mt-5 w-full" loading={busy} disabled={!token} onClick={restore}>
          Restore my email
        </Button>
      )}
    </Card>
  );
}
