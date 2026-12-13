"use client";

import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import { REQUEST_KINDS } from "@/lib/governance";
import { formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";

const TONE = { Pending: "warning", Done: "success", Declined: "neutral" };
const BLANK = { kind: "password", message: "", newEmail: "", count: "1" };

/**
 * Requests to the super admin, for Admins and Content Checkers: a new password or sign-in email (staff can't change their
 * own), and for Admins, more Content Checkers. The super admin answers each one; the answer shows here and as a notification.
 */
export function StaffRequestsSection({ kinds }) {
  const { user } = useSession();
  const allowed = kinds ?? (user.roles.includes("admin") ? ["password", "email", "checkers"] : ["password", "email"]);
  const [form, setForm] = useState({ ...BLANK, kind: allowed[0] });
  const [errors, setErrors] = useState({});
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);

  useEffect(() => {
    let live = true;
    api.team.myRequests(user).then(
      (list) => live && setItems(list),
      () => live && setItems([]),
    );
    return () => {
      live = false;
    };
  }, [user]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (form.message.trim().length < 10) found.message = "Explain your request (at least 10 characters).";
    if (form.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.newEmail.trim())) found.newEmail = "Enter a valid email address.";
    const count = Number(form.count);
    if (form.kind === "checkers" && !(Number.isInteger(count) && count >= 1 && count <= 20)) found.count = "Ask for 1 to 20 Checkers.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setSent(null);
    try {
      const body = { kind: form.kind, message: form.message.trim(), ...(form.kind === "email" ? { newEmail: form.newEmail.trim() } : {}), ...(form.kind === "checkers" ? { count } : {}) };
      const made = await api.team.sendRequest(user, body);
      setItems((list) => [made, ...(list ?? [])]);
      setForm({ ...BLANK, kind: form.kind });
      setSent("Your request was sent to the super admin. You will get a notification when they answer.");
    } catch (e) {
      setErrors(e.details && Object.keys(e.details).length ? e.details : { form: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">Requests to the super admin</h2>
      <p className="mt-1 text-body-md text-body">Staff accounts can&apos;t change their own password or sign-in email, so nobody can take over a staff account from a stolen session. Ask the super admin here.</p>
      <form noValidate onSubmit={submit} className="mt-4 flex flex-col gap-4">
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        {sent && <Alert tone="success">{sent}</Alert>}
        <SelectField label="What do you need?" value={form.kind} onChange={set("kind")} options={allowed.map((k) => ({ value: k, label: REQUEST_KINDS[k] }))} />
        {form.kind === "email" && <TextField label="New sign-in email" type="email" value={form.newEmail} onChange={set("newEmail")} error={errors.newEmail} autoComplete="email" />}
        {form.kind === "checkers" && <TextField label="How many Checkers?" inputMode="numeric" value={form.count} onChange={set("count")} error={errors.count} />}
        <TextAreaField label="Why?" rows={3} maxLength={1000} value={form.message} onChange={set("message")} error={errors.message} hint="At least 10 characters." />
        <Button type="submit" className="self-start" loading={busy}>
          <Send className="size-4" aria-hidden="true" /> Send request
        </Button>
      </form>
      <h3 className="mt-6 text-body-lg font-semibold text-ink">Your requests</h3>
      {items === null ? (
        <Skeleton className="mt-2 h-16 w-full" />
      ) : items.length === 0 ? (
        <p className="mt-2 text-body-md text-muted">No requests yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line rounded-control border border-line" aria-label="Your requests">
          {items.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 px-3 py-2 text-body-md">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {REQUEST_KINDS[r.kind]}
                  {r.count ? `: ${r.count}` : ""}
                  {r.newEmail ? `: ${r.newEmail}` : ""}
                </span>
                <Badge tone={TONE[r.status]}>{r.status}</Badge>
              </div>
              <span className="text-caption-md text-muted">Sent {formatTimeAgo(r.createdAt)}</span>
              {r.response && <span className="text-caption-md text-body">Super admin: {r.response}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
