"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { isEmail, validateVerificationCode } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";
import { DevMailbox } from "@/components/auth/DevMailbox";

export function VerifyEmailForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { signIn } = useSession();
  const email = params.get("email") ?? "";
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!isEmail(email)) {
    return (
      <Card className="p-6 sm:p-8">
        <h1 className="text-headline-lg">Verify your email</h1>
        <Alert tone="danger" className="mt-4">
          This verification link is incomplete. Create an account or sign in to get a new code.
        </Alert>
        <Button href="/signup" className="mt-4">
          Create an account
        </Button>
      </Card>
    );
  }

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateVerificationCode(code);
    setError(found.code ?? null);
    setNotice(null);
    if (found.code) return;
    setBusy(true);
    try {
      const user = await api.auth.verifyEmail(email, code.trim());
      if (api.auth.signsInOnVerify) {
        signIn(user);
        router.replace(homePathFor(user));
      } else {
        // The real API verifies the address but does not start a session, so ask for the password once.
        router.replace("/login?verified=1");
      }
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      await api.auth.resendVerification(email);
      setNotice("If this account still needs verifying, a new code has been sent. Older codes no longer work.");
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Card className="p-6 sm:p-8">
      <MailCheck className="size-8 text-primary" aria-hidden="true" />
      <h1 className="mt-3 text-headline-lg">Verify your email</h1>
      <p className="mt-1 text-body-md text-muted">
        Enter the 6-digit code for <strong className="text-ink">{email}</strong>. It expires in 15 minutes.
      </p>
      {notice && (
        <Alert tone="success" className="mt-4">
          {notice}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        <TextField label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={error} />
        <Button type="submit" size="lg" loading={busy}>
          Verify email
        </Button>
      </form>
      <DevMailbox email={email} kind="verify" />
      <p className="mt-6 text-center text-body-md text-muted">
        Didn&apos;t get a code?{" "}
        <button type="button" onClick={resend} className="font-semibold text-primary hover:underline">
          Send a new code
        </button>
        {" · "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </Card>
  );
}
