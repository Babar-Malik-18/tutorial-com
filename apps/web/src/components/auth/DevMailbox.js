"use client";

import { useMemo } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { Alert } from "@/components/ui/display";

/**
 * Development stand-in for email. No email is sent and no email service is
 * configured (D12 is a later phase), so the message that would have been
 * emailed is shown here. It exists only on the mock adapter.
 */
export function DevMailbox({ email, kind }) {
  const outbox = useStoredValue(api.auth.outboxKey, []);
  const message = useMemo(() => outbox.find((m) => m.kind === kind && m.to === email.trim().toLowerCase()), [outbox, kind, email]);
  if (!message) return null;
  return (
    <Alert tone="warning" title="Development mailbox: no email was sent" className="mt-4">
      <p>Email delivery is not configured yet. In production this message would arrive in your inbox.</p>
      {kind === "verify" ? (
        <p className="mt-1">
          Your verification code: <strong className="font-mono text-body-lg tracking-widest">{message.code}</strong>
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
