"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { passwordStrength, validateSignup } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { cn } from "@/lib/cn";
import { InDevelopment } from "@/components/ui/InDevelopment";

const STRENGTH = [
  { label: "Too weak", color: "bg-danger" },
  { label: "Weak", color: "bg-danger" },
  { label: "Fair", color: "bg-warning-fg" },
  { label: "Good", color: "bg-primary" },
  { label: "Strong", color: "bg-success-fg" },
];

export function SignupForm() {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: "", password: "", confirm: "", terms: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const strength = passwordStrength(values.password);

  const set = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateSignup(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const user = await api.auth.signup(values);
      router.replace(`/verify-email?email=${encodeURIComponent(user.email)}`);
    } catch (e) {
      setFormError(e.message);
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-headline-lg">Create your account</h1>
      <InDevelopment feature="auth" className="mt-3" />
      <p className="mt-1 text-body-md text-muted">Join as a student and start learning programming.</p>
      {formError && (
        <Alert tone="danger" className="mt-4">
          {formError}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
        <TextField label="Full name" autoComplete="name" required value={values.name} onChange={set("name")} error={errors.name} />
        <TextField label="Email address" type="email" autoComplete="email" required value={values.email} onChange={set("email")} error={errors.email} />
        <div>
          <TextField label="Password" type="password" autoComplete="new-password" required value={values.password} onChange={set("password")} error={errors.password} hint="At least 8 characters, including a letter and a number." />
          {values.password && (
            <div className="mt-2" aria-live="polite">
              <div className="flex gap-1" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < strength ? STRENGTH[strength].color : "bg-neutral-bg")} />
                ))}
              </div>
              <p className="mt-1 text-caption-md text-muted">Password strength: {STRENGTH[strength].label}</p>
            </div>
          )}
        </div>
        <TextField label="Confirm password" type="password" autoComplete="new-password" required value={values.confirm} onChange={set("confirm")} error={errors.confirm} />
        <Checkbox
          label={
            <>
              I agree to the{" "}
              <Link href="/terms" target="_blank" className="font-medium text-primary hover:underline">
                Terms of use
              </Link>{" "}
              and the{" "}
              <Link href="/privacy" target="_blank" className="font-medium text-primary hover:underline">
                Privacy notice
              </Link>
              .
            </>
          }
          checked={values.terms}
          onChange={set("terms")}
          error={errors.terms}
        />
        <Button type="submit" size="lg" loading={busy}>
          Create account
        </Button>
      </form>
      <GoogleButton label="Sign up with Google" />
      <p className="mt-6 text-center text-body-md text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
