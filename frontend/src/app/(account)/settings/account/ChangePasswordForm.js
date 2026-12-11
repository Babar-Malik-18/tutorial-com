"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { passwordStrength, validateNewPassword } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";

/** Change the password while signed in (M2-FE-4). Needs the current password; other devices are signed out by the server. */
export function ChangePasswordForm() {
  const [values, setValues] = useState({ current: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const found = validateNewPassword(values);
    if (!values.current) found.current = "Enter your current password.";
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.auth.changePassword(values.current, values.password);
      setValues({ current: "", password: "", confirm: "" });
      setMessage({ tone: "success", text: "Password changed. You were signed out on your other devices." });
    } catch (e) {
      const fields = e.details ?? {};
      if (fields.currentPassword || fields.newPassword) setErrors({ current: fields.currentPassword, password: fields.newPassword });
      else setMessage({ tone: "danger", text: e.message || "Your password could not be changed. It is unchanged." });
    } finally {
      setBusy(false);
    }
  };

  const strength = ["Too weak", "Weak", "Fair", "Good", "Strong"][passwordStrength(values.password)];
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">Change password</h2>
      <p className="mt-1 text-body-md text-muted">Choose a password you don&apos;t use anywhere else.</p>
      {message && (
        <Alert tone={message.tone} className="mt-4">
          {message.text}
        </Alert>
      )}
      <form noValidate onSubmit={onSubmit} className="mt-4 flex max-w-md flex-col gap-4">
        <TextField label="Current password" type="password" autoComplete="current-password" required value={values.current} onChange={set("current")} error={errors.current} />
        <TextField label="New password" type="password" autoComplete="new-password" required value={values.password} onChange={set("password")} error={errors.password} hint="At least 8 characters, including a letter and a number." />
        {values.password && (
          <p className="-mt-2 text-caption-md text-muted" aria-live="polite">
            Password strength: {strength}
          </p>
        )}
        <TextField label="Confirm new password" type="password" autoComplete="new-password" required value={values.confirm} onChange={set("confirm")} error={errors.confirm} />
        <Button type="submit" loading={busy} className="self-start">
          Change password
        </Button>
      </form>
    </Card>
  );
}
