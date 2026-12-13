"use client";

import { useCallback, useEffect, useState } from "react";
import { Scale } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatDate, formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";

/**
 * Tutors' appeals against an Admin's removal (owner's decisions, 2026-12-13; no super admin). The Admin decides: restore
 * the content or keep it removed, with a reason the Tutor reads. A Tutor appeals at most twice per removal: within 30 days,
 * then once more 30 days after a rejection.
 */
export function AppealsManager() {
  const { user } = useSession();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.moderation.appeals(user));
    } catch (e) {
      setError(e.message || "Appeals could not be loaded.");
    }
  }, [user]);
  useEffect(() => {
    let live = true;
    api.moderation.appeals(user).then(
      (list) => live && setItems(list),
      (e) => live && setError(e.message || "Appeals could not be loaded."),
    );
    return () => {
      live = false;
    };
  }, [user]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Appeals" description="Tutors asking for removed content to come back. Read the removal reason and the appeal, then decide with a reason." />
      {notice && (
        <Alert tone="success" className="mb-4">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}
      {!items && !error ? (
        <Skeleton className="h-48 w-full rounded-card" />
      ) : items?.length === 0 ? (
        <EmptyState icon={Scale} title="No appeals waiting" description="When a Tutor appeals a removal, it shows here." />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Appeals">
          {items?.map((a) => (
            <li key={a.id}>
              <AppealCard
                appeal={a}
                actor={user}
                onDone={async (text) => {
                  setNotice(text);
                  await load();
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AppealCard({ appeal, actor, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const act = async (kind, run, text) => {
    setBusy(kind);
    setError(null);
    try {
      await run();
      await onDone(text);
    } catch (e) {
      setError(e.details?.reason ?? e.message);
      setBusy(null);
    }
  };
  const decide = (decision) => (reason.trim().length < 10 ? setError("Give a reason of at least 10 characters.") : act(decision, () => api.moderation.decideAppeal(actor, appeal.id, { decision, reason: reason.trim() }), decision === "Restore" ? `“${appeal.title}” is back. The Tutor was told.` : "The appeal was rejected. The Tutor was told the reason."));

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-ink">{appeal.title}</p>
        <Badge tone="neutral">Appeal {appeal.number} of 2</Badge>
      </div>
      <p className="text-caption-md text-muted">
        By {appeal.tutorName || "a Tutor"} · sent {formatTimeAgo(appeal.createdAt)} · removed on {formatDate(appeal.removedAt)}
      </p>
      <div className="rounded-control border border-line bg-neutral-bg/50 p-3 text-body-md">
        <p className="text-caption-md font-semibold text-muted">Why it was removed</p>
        <p className="text-ink">{appeal.removalReason || "No reason recorded."}</p>
        <p className="mt-2 text-caption-md font-semibold text-muted">The Tutor&apos;s appeal</p>
        <p className="text-ink">{appeal.message}</p>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
        <>
          <TextAreaField label="Reason for your decision" required rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} hint="The Tutor reads this reason." />
          <div className="flex flex-wrap gap-2">
            <Button loading={busy === "Restore"} onClick={() => decide("Restore")}>
              Restore content
            </Button>
            <Button variant="danger" loading={busy === "Reject"} onClick={() => decide("Reject")}>
              Keep removed
            </Button>
          </div>
        </>
    </Card>
  );
}
