"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";

const TONE = { Pending: "warning", Restored: "success", Rejected: "danger" };

/**
 * Appeal an administrator's removal (owner's decisions, 2026-12-13), like YouTube: the first appeal within 30 days of the
 * removal; if it is rejected, one more 30 days after that decision; never more than two. The Admins decide and give a reason.
 */
export function AppealModal({ content, actor, onClose, onSent }) {
  const [state, setState] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const id = content?.id;

  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    api.moderation.contentAppeals(actor, id).then(
      (s) => live && setState(s),
      (e) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [id, actor]);

  const until = content?.deletesAt ? formatDate(content.deletesAt) : null; // then the content is deleted for good
  if (!content) return <Modal open={false} onClose={onClose} title="Appeal" />;
  const submit = async () => {
    if (message.trim().length < 20) return setError("Explain why the content should come back (at least 20 characters).");
    setBusy(true);
    setError(null);
    try {
      await api.moderation.appeal(actor, id, message.trim());
      onSent("Your appeal was sent. An administrator will decide and tell you the reason.");
      onClose();
    } catch (e) {
      setError(e.details?.message ?? e.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Appeal: ${content.title}`}
      description={`Removed on ${formatDate(content.removedAt)}. Reason: ${content.removalReason || "none recorded"}`}
      footer={
        state?.canAppeal ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={busy} onClick={submit}>
              Send appeal
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {!state && !error ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <div className="flex flex-col gap-4">
          {error && <Alert tone="danger">{error}</Alert>}
          {state?.items?.length > 0 && (
            <ol className="divide-y divide-line rounded-control border border-line" aria-label="Your appeals">
              {state.items.map((a) => (
                <li key={a.id} className="px-3 py-2 text-body-md">
                  <p className="flex items-center gap-2 font-medium text-ink">
                    Appeal {a.number} of 2 <Badge tone={TONE[a.status]}>{a.status === "Restored" ? "Accepted" : a.status}</Badge>
                  </p>
                  <p className="text-body">{a.message}</p>
                  {a.decisionReason && <p className="text-caption-md text-muted">Decision ({formatDate(a.decidedAt)}): {a.decisionReason}</p>}
                </li>
              ))}
            </ol>
          )}
          {state?.canAppeal ? (
            <TextAreaField
              label="Why should it come back?"
              required
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              hint={state.closesAt ? `At least 20 characters. You can appeal until ${formatDate(state.closesAt)}.` : `At least 20 characters. This is your last appeal for this removal.${until ? ` You can send it until ${until}.` : ""}`}
            />
          ) : (
            state && <Alert tone="info">{state.why}{state.nextAppealAt ? ` You can appeal again from ${formatDate(state.nextAppealAt)}.` : ""}{until ? ` The content is deleted for good on ${until}.` : ""}</Alert>
          )}
        </div>
      )}
    </Modal>
  );
}
