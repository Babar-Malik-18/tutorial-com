"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, homePathFor } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { validateLogin, safeRedirectPath } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";
import { AccountRemoved } from "@/components/auth/AccountRemoved";
import { GoogleButton } from "@/components/auth/GoogleButton";

/** Only allow same-origin relative redirects after sign-in. */
const safeNext = (next) => safeRedirectPath(next, typeof window === "undefined" ? undefined : window.location.origin);

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { signIn } = useSession();
  const [values, setValues] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState(null); // a removed Tutor account: the reason, and the appeal form
  const next = safeNext(params.get("next"));

  const finish = (user) => {
    signIn(user);
    router.replace(next ?? homePathFor(user));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateLogin(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      finish(await api.auth.login(values));
    } catch (e) {
      if (e.code === "EMAIL_NOT_VERIFIED") {
        router.push(`/verify-email?email=${encodeURIComponent(values.email.trim())}`);
        return;
      }
      if (e.code === "ACCOUNT_REMOVED" && e.details) setRemoval(e.details);
      else setFormError(e.message);
      setBusy(false);
    }
  };

  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  if (removal) return <AccountRemoved removal={removal} onBack={() => setRemoval(null)} />;
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-headline-lg">Welcome back</h1>
      <p className="mt-1 text-body-md text-muted">Sign in to continue learning.</p>
      {params.get("verified") === "1" && (
        <Alert tone="success" className="mt-4" title="Email verified">
          Your account is ready. Sign in to continue.
        </Alert>
      )}
      {params.get("deleted") === "1" && (
        <Alert tone="success" className="mt-4">
          Your account and its data were deleted.
        </Alert>
      )}
      {params.get("signedOut") === "1" && (
        <Alert tone="success" className="mt-4">
          You&apos;ve signed out. See you next time.
        </Alert>
      )}
      {next && (
        <Alert tone="info" className="mt-4">
          Please sign in to continue.
        </Alert>
      )}
      {formError && (
        <Alert tone="danger" className="mt-4">
          {formError}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        <TextField label="Email address" type="email" autoComplete="email" required value={values.email} onChange={set("email")} error={errors.email} />
        <TextField label="Password" type="password" autoComplete="current-password" required value={values.password} onChange={set("password")} error={errors.password} />
        <Link href="/forgot-password" className="-mt-2 self-end text-body-md font-medium text-primary hover:underline">
          Forgot password?
        </Link>
        <Button type="submit" size="lg" loading={busy}>
          Sign in
        </Button>
      </form>
      <GoogleButton next={next} />
      <p className="mt-6 text-center text-body-md text-muted">
        New to Tutorial.com?{" "}
        <Link href="/signup" className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>

    </Card>
  );
}
