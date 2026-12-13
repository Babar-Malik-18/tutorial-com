"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { Alert } from "@/components/ui/display";

/**
 * Development stand-in for email. It appears only when no email service is configured: on the mock adapter, or
 * when the real API has no SMTP settings (it then exposes a development mailbox, which is polled here). When the
 * API sends real email the mailbox does not exist and nothing is shown.
 */
export function DevMailbox({ email, kind }) {
  const outbox = useStoredValue(api.auth.outboxKey, []);
  useEffect(() => {
    if (!api.auth.fetchDevMailbox || !email) return undefined;
    let stopped = false;
    let timer;
    const poll = async () => {
      const available = await api.auth.fetchDevMailbox(email.trim().toLowerCase());
      if (!stopped && available) timer = setTimeout(poll, 3000);
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [email]);
  const message = useMemo(() => outbox.find((m) => m.kind === kind && m.to === email.trim().toLowerCase()), [outbox, kind, email]);
  if (!message) return null;
  return (
    <Alert tone="warning" title="Development mailbox: no email was sent" className="mt-4">
      <p>Email delivery is not configured on this server, so the message is shown here instead of being emailed.</p>
      {message.code ? (
        <p className="mt-1">
          {kind === "password-change" ? "Your password change code:" : "Your verification code:"} <strong className="font-mono text-body-lg tracking-widest">{message.code}</strong>
        </p>
      ) : (
        <p className="mt-1">
          <Link className="font-semibold underline" href={`/reset-password?token=${message.token}`}>
            Open the reset link
          </Link>{" "}
          (valid for 30 minutes, single use).
        </p>
      )}
    </Alert>
  );
}
