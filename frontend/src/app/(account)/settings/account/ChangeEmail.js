"use client";

import { useEffect, useState } from "react";
import { MailCheck } from "lucide-react";
import { api } from "@/lib/api";
import { validateEmailOnly, validateVerificationCode } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/display";

/**
 * Change the account email (M2-FE-4). Step 1: the new address and the current password. Step 2: the 6-digit code sent
 * to the new address. The server then switches the email, signs out other devices and tells the old address.
 */
export function ChangeEmail({ currentEmail }) {
  const flow = api.auth.emailChange;
  const [step, setStep] = useState("idle"); // idle | form | code
  const [pending, setPending] = useState(null);
  const [values, setValues] = useState({ email: "", password: "", code: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(null);

  // Resume a request started earlier (for example in another tab) while its code is still valid.
  useEffect(() => {
    let live = true;
    flow
      ?.pending()
      .then((email) => {
        if (live && email) {
          setPending(email);
          setStep("code");
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [flow]);

  if (!flow) return <p className="text-caption-md text-muted">The email address can&apos;t be changed in this demo.</p>;

  const set = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const run = async (name, action) => {
    setBusy(name);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      const fields = e.details ?? {};
      if (fields.newEmail || fields.password || fields.code) setErrors({ email: fields.newEmail, password: fields.password, code: fields.code });
      else setMessage({ tone: "danger", text: e.message || "Something went wrong. Try again." });
    } finally {
      setBusy(null);
    }
  };

  const start = (event) => {
    event.preventDefault();
    const found = {};
    const email = values.email.trim().toLowerCase();
    const emailError = validateEmailOnly({ email }).email;
    if (emailError) found.email = emailError;
    else if (email === currentEmail) found.email = "This is already your email address.";
    if (!values.password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length) return;
    run("start", async () => {
      setPending(await flow.start(email, values.password));
      setValues({ email: "", password: "", code: "" });
      setStep("code");
    });
  };
  const confirm = (event) => {
    event.preventDefault();
    const codeError = validateVerificationCode(values.code).code;
    if (codeError) return setErrors({ code: codeError });
    run("confirm", async () => {
      const user = await flow.confirm(values.code.trim());
      setValues({ email: "", password: "", code: "" });
      setPending(null);
      setStep("idle");
      setMessage({ tone: "success", text: `Your email is now ${user.email}. You were signed out on your other devices, and your old address was told about the change.` });
    });
  };
  const resend = () => run("resend", async () => {
    await flow.resend();
    setMessage({ tone: "info", text: `A new code was sent to ${pending}.` });
  });
  const cancel = () => run("cancel", async () => {
    await flow.cancel();
    setPending(null);
    setStep("idle");
    setValues({ email: "", password: "", code: "" });
  });

  return (
    <div className="mt-2">
      {message && (
        <Alert tone={message.tone} className="mb-3">
          {message.text}
        </Alert>
      )}
      {step === "idle" && (
        <Button size="sm" variant="secondary" onClick={() => setStep("form")}>
          Change email
        </Button>
      )}
      {step === "form" && (
        <form noValidate onSubmit={start} className="flex max-w-md flex-col gap-3 rounded-card border border-line p-4">
          <TextField label="New email address" type="email" autoComplete="email" required value={values.email} onChange={set("email")} error={errors.email} />
          <TextField label="Current password" type="password" autoComplete="current-password" required value={values.password} onChange={set("password")} error={errors.password} hint="To confirm it's you." />
          <div className="flex gap-2">
            <Button type="submit" size="sm" loading={busy === "start"}>
              Send code
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setStep("idle")}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {step === "code" && (
        <form noValidate onSubmit={confirm} className="flex max-w-md flex-col gap-3 rounded-card border border-line p-4">
          <p className="flex items-start gap-2 text-body-md text-ink">
            <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              We sent a 6-digit code to <strong>{pending}</strong>. It expires in 15 minutes. Check your spam folder if you can&apos;t see it.
            </span>
          </p>
          <TextField label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={values.code} onChange={set("code")} error={errors.code} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy === "confirm"}>
              Confirm new email
            </Button>
            <Button type="button" size="sm" variant="secondary" loading={busy === "resend"} onClick={resend}>
              Send a new code
            </Button>
            <Button type="button" size="sm" variant="ghost" loading={busy === "cancel"} onClick={cancel}>
              Cancel change
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
