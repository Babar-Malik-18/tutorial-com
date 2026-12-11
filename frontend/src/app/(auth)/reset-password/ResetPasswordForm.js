"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { api } from "@/lib/api";
import { passwordStrength, validateNewPassword } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card, Skeleton } from "@/components/ui/display";

export function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState("checking"); // checking | valid | invalid | done
  const [values, setValues] = useState({ password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (token ? api.auth.checkResetToken(token) : Promise.resolve(false))
      .then((ok) => active && setState(ok ? "valid" : "invalid"))
      .catch(() => active && setState("invalid"));
    return () => {
      active = false;
    };
  }, [token]);

  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateNewPassword(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.auth.resetPassword(token, values.password);
      setState("done");
    } catch (e) {
      if (e.code === "TOKEN_INVALID" || e.code === "TOKEN_EXPIRED") setState("invalid");
      else setFormError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (state === "checking") return <Skeleton className="h-72 w-full rounded-card" />;

  if (state === "invalid") {
    return (
      <Card className="p-6 sm:p-8">
        <h1 className="text-headline-lg">Link expired or invalid</h1>
        <Alert tone="danger" className="mt-4">
          This password reset link is invalid, has expired or has already been used.
        </Alert>
        <Button href="/forgot-password" className="mt-4 w-full">
          Request a new link
        </Button>
      </Card>
    );
  }

  if (state === "done") {
    return (
      <Card className="p-6 text-center sm:p-8">
        <CheckCircle2 className="mx-auto size-10 text-success-fg" aria-hidden="true" />
        <h1 className="mt-3 text-headline-lg">Password updated</h1>
        <p className="mt-1 text-body-md text-muted">You can now sign in with your new password.</p>
        <Button href="/login" size="lg" className="mt-6 w-full">
          Go to sign in
        </Button>
      </Card>
    );
  }

  const strength = ["Too weak", "Weak", "Fair", "Good", "Strong"][passwordStrength(values.password)];
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-headline-lg">Set a new password</h1>
      <p className="mt-1 text-body-md text-muted">Choose a password you don&apos;t use anywhere else.</p>
      {formError && (
        <Alert tone="danger" className="mt-4">
          {formError}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        <TextField label="New password" type="password" autoComplete="new-password" required value={values.password} onChange={set("password")} error={errors.password} hint="At least 8 characters, including a letter and a number." />
        {values.password && (
          <p className="-mt-2 text-caption-md text-muted" aria-live="polite">
            Password strength: {strength}
          </p>
        )}
        <TextField label="Confirm new password" type="password" autoComplete="new-password" required value={values.confirm} onChange={set("confirm")} error={errors.confirm} />
        <Button type="submit" size="lg" loading={busy}>
          Update password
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
