"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import { passwordStrength, validateNewPassword } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";
import { DevMailbox } from "@/components/auth/DevMailbox";

const EMPTY = { current: "", password: "", confirm: "", code: "" };

/**
 * Change the password while signed in (M2-FE-4), in two steps: the current password sends a 6-digit code to the account's
 * email, then the code and the new password change it (owner's request, 2026-12-12). Other devices are signed out.
 */
export function ChangePasswordForm() {
  const { user } = useSession();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState(null);

  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const showProblem = (e, fallback) => {
    const fields = e.details ?? {};
    if (fields.currentPassword || fields.newPassword || fields.code) setErrors({ current: fields.currentPassword, password: fields.newPassword, code: fields.code });
    else if (e.code === "TOKEN_INVALID" || e.code === "TOKEN_EXPIRED") setErrors({ code: e.message });
    else setMessage({ tone: "danger", text: e.message || fallback });
  };

  const sendCode = async (event) => {
    event?.preventDefault();
    setMessage(null);
    if (!values.current) return setErrors({ current: "Enter your current password." });
    setBusy(true);
    try {
      const sent = await api.auth.requestPasswordCode({ userId: user.id, currentPassword: values.current });
      setSentTo(sent?.sentTo ?? user.email);
      setErrors({});
    } catch (e) {
      showProblem(e, "We couldn't send the code. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  const change = async (event) => {
    event.preventDefault();
    const found = validateNewPassword(values);
    if (!/^\d{6}$/.test(values.code.trim())) found.code = "Enter the 6-digit code from your email.";
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.auth.changePassword({ userId: user.id, currentPassword: values.current, newPassword: values.password, code: values.code.trim() });
      setValues(EMPTY);
      setSentTo(null);
      setMessage({ tone: "success", text: "Password changed. You were signed out on your other devices." });
    } catch (e) {
      showProblem(e, "Your password could not be changed. It is unchanged.");
    } finally {
      setBusy(false);
    }
  };

  const strength = ["Too weak", "Weak", "Fair", "Good", "Strong"][passwordStrength(values.password)];
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">Change password</h2>
      <p className="mt-1 text-body-md text-muted">For your security we email you a 6-digit code before the password changes.</p>
      {message && (
        <Alert tone={message.tone} className="mt-4">
          {message.text}
        </Alert>
      )}
      {!sentTo ? (
        <form noValidate onSubmit={sendCode} className="mt-4 flex max-w-md flex-col gap-4">
          <TextField label="Current password" type="password" autoComplete="current-password" required value={values.current} onChange={set("current")} error={errors.current} />
          <Button type="submit" loading={busy} className="self-start">
            Email me a code
          </Button>
        </form>
      ) : (
        <form noValidate onSubmit={change} className="mt-4 flex max-w-md flex-col gap-4">
          <Alert tone="info">
            We sent a 6-digit code to <strong>{sentTo}</strong>. It expires in 15 minutes.
          </Alert>
          <TextField label="Code from your email" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={values.code} onChange={set("code")} error={errors.code} />
          <TextField label="New password" type="password" autoComplete="new-password" required value={values.password} onChange={set("password")} error={errors.password} hint="At least 8 characters, including a letter and a number." />
          {values.password && (
            <p className="-mt-2 text-caption-md text-muted" aria-live="polite">
              Password strength: {strength}
            </p>
          )}
          <TextField label="Confirm new password" type="password" autoComplete="new-password" required value={values.confirm} onChange={set("confirm")} error={errors.confirm} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={busy}>
              Change password
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => sendCode()}>
              Send a new code
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setSentTo(null);
                setValues(EMPTY);
                setErrors({});
              }}
            >
              Cancel
            </Button>
          </div>
          <DevMailbox email={sentTo} kind="password-change" />
        </form>
      )}
    </Card>
  );
}
