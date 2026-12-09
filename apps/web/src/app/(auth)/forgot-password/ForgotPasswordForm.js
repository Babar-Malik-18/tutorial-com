"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { validateEmailOnly } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";
import { DevMailbox } from "@/components/auth/DevMailbox";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState(null);
  const [failure, setFailure] = useState(null);
  const [sentTo, setSentTo] = useState(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateEmailOnly({ email });
    setError(found.email ?? null);
    setFailure(null);
    if (found.email) return;
    setBusy(true);
    try {
      await api.auth.requestPasswordReset(email.trim());
      setSentTo(email.trim());
    } catch (e) {
      // A failed recovery service must not look like success (M1-FE-3).
      setFailure(e.message || "We couldn't start the reset. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <Card className="p-6 sm:p-8">
        <h1 className="text-headline-lg">Check your email</h1>
        <p className="mt-2 text-body-md text-muted">
          If an account exists for <strong className="text-ink">{sentTo}</strong>, we&apos;ve sent a link to reset the password. It expires in 30 minutes and works once.
        </p>
        <DevMailbox email={sentTo} kind="reset" />
        <Button href="/login" variant="secondary" className="mt-6 w-full">
          Back to sign in
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-headline-lg">Forgot your password?</h1>
      <p className="mt-1 text-body-md text-muted">Enter your email address and we&apos;ll send you a link to reset it.</p>
      {failure && (
        <Alert tone="danger" className="mt-4">
          {failure}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        <TextField label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
        <Button type="submit" size="lg" loading={busy}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-center text-body-md">
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </Card>
  );
}
