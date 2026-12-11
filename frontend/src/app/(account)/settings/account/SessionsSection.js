"use client";

import { useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Alert, Card } from "@/components/ui/display";

/** Sign out of every other device (M1-FE-5). Shown only where the server supports it. */
export function SessionsSection() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  if (!api.auth.logoutAll) return null;
  const run = async () => {
    if (!window.confirm("Sign out of all other devices? You stay signed in here.")) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.auth.logoutAll();
      setMessage({ tone: "success", text: "You were signed out of all other devices." });
    } catch (e) {
      setMessage({ tone: "danger", text: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-headline-sm">
        <MonitorSmartphone className="size-5 text-primary" aria-hidden="true" /> Signed-in devices
      </h2>
      <p className="mt-1 text-body-md text-muted">Lost a phone or used a shared computer? End every other session. Changing your password does this too.</p>
      {message && (
        <Alert tone={message.tone} className="mt-4">
          {message.text}
        </Alert>
      )}
      <Button variant="secondary" className="mt-4" loading={busy} onClick={run}>
        Sign out of all other devices
      </Button>
    </Card>
  );
}
