"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Card } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";

const TONE = { Pending: "warning", Restored: "success", Rejected: "danger" };

/**
 * What a removed Tutor sees after a correct sign-in (owner's request, 2026-12-28): why the account was removed, their
 * appeals and the Admin's answers, and the form to appeal. The rule is the one for removed content: within 30 days, then
 * once more 30 days after a rejection. `removal` comes with the ACCOUNT_REMOVED answer; its token can only send an appeal.
 */
export function AccountRemoved({ removal, onBack }) {
  const [state, setState] = useState(removal);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (message.trim().length < 20) return setError("Explain why the account should come back (at least 20 characters).");
    setBusy(true);
    setError(null);
    try {
      setState(await api.auth.appealRemoval({ token: removal.token, message: message.trim() }));
      setSent(true);
    } catch (e) {
      setError(e.details?.message ?? e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-headline-lg">Your account was removed</h1>
      <p className="mt-1 text-body-md text-muted">An administrator removed it on {formatDate(state.removedAt)}. Your videos and courses are not public, and nothing was deleted.</p>
      <div className="mt-4 rounded-control border border-line bg-neutral-bg/50 p-3 text-body-md">
        <p className="text-caption-md font-semibold text-muted">Reason</p>
        <p className="text-ink">{state.reason || "No reason recorded."}</p>
      </div>
      {sent && (
        <Alert tone="success" className="mt-4" title="Appeal sent">
          An administrator will decide. If it is accepted, your account and content come back.
        </Alert>
      )}
      {error && (
        <Alert tone="danger" className="mt-4">
          {error}
        </Alert>
      )}
      {state.items?.length > 0 && (
        <ol className="mt-4 divide-y divide-line rounded-control border border-line" aria-label="Your appeals">
          {state.items.map((a) => (
            <li key={a.id} className="px-3 py-2 text-body-md">
              <p className="flex items-center gap-2 font-medium text-ink">
                Appeal {a.number} of 2 <Badge tone={TONE[a.status]}>{a.status === "Restored" ? "Accepted" : a.status}</Badge>
              </p>
              <p className="text-body">{a.message}</p>
              {a.decisionReason && (
                <p className="text-caption-md text-muted">
                  Decision ({formatDate(a.decidedAt)}): {a.decisionReason}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {state.canAppeal ? (
        <form noValidate onSubmit={submit} className="mt-4 flex flex-col gap-4">
          <TextAreaField
            label="Why should your account come back?"
            required
            rows={4}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            hint={state.closesAt ? `At least 20 characters. You can appeal until ${formatDate(state.closesAt)}.` : "At least 20 characters. This is your last appeal for this removal."}
          />
          <Button type="submit" size="lg" loading={busy}>
            Send appeal
          </Button>
        </form>
      ) : (
        !sent && (
          <Alert tone="info" className="mt-4">
            {state.why}
            {state.nextAppealAt ? ` You can appeal again from ${formatDate(state.nextAppealAt)}.` : ""}
          </Alert>
        )
      )}
      <Button variant="secondary" className="mt-4 w-full" onClick={onBack}>
        Back to sign in
      </Button>
    </Card>
  );
}
