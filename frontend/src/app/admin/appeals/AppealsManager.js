"use client";

import { useCallback, useEffect, useState } from "react";
import { Scale } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useNewestNotice } from "@/lib/hooks";
import { formatDate, formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Tabs } from "@/components/ui/interactive";

const TABS = [
  { id: "all", label: "All" },
  { id: "1", label: "1st appeal" },
  { id: "2", label: "2nd appeal" },
];

/**
 * Tutors' appeals against an Admin's removal of content or of their account (owner's decisions, 2026-12-13 and 2026-12-28; no
 * super admin). The Admin decides: restore it (an account comes back with its content) or keep it removed, with a reason the Tutor reads. A Tutor appeals at most twice per removal: within 30 days,
 * then once more 30 days after a rejection.
 */
export function AppealsManager() {
  const { user } = useSession();
  const news = useNewestNotice(user.id); // a new notification may be about this list: load it again
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [tab, setTab] = useState("all");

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
  }, [user, news]);

  const listed = (items ?? []).filter((a) => tab === "all" || String(a.number) === tab);
  const { shown, pager } = usePaged(listed, 5, tab);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Appeals" description="Tutors asking for removed content, or their removed account, to come back: a 1st appeal within 30 days of the removal, and a 2nd (last) one 30 days after a rejection. Read the removal reason and the appeal, then decide with a reason." />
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
      <Tabs label="Appeal" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ ...t, count: items ? items.filter((a) => t.id === "all" || String(a.number) === t.id).length : undefined }))} className="mb-4" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
      {!items && !error ? (
        <Skeleton className="h-48 w-full rounded-card" />
      ) : listed.length === 0 ? (
        <EmptyState icon={Scale} title="No appeals waiting" description={tab === "2" ? "Second appeals come 30 days after a first appeal was rejected." : "When a Tutor appeals a removal, it shows here."} />
      ) : (
        <>
        <ul data-paged className="flex scroll-mt-24 flex-col gap-3" aria-label="Appeals">
          {shown.map((a) => (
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
        <Pagination {...pager} label="Appeal pages" className="mt-4" />
        </>
      )}
      </div>
    </div>
  );
}

function AppealCard({ appeal, actor, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const ofAccount = appeal.kind === "account";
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
  const decide = (decision) => (reason.trim().length < 10 ? setError("Give a reason of at least 10 characters.") : act(decision, () => api.moderation.decideAppeal(actor, appeal.id, { kind: appeal.kind, decision, reason: reason.trim() }), decision === "Restore" ? (ofAccount ? `${appeal.title}’s ${appeal.suspendedBefore ? "content is back; the account is still suspended from before" : "account and content are back"}. The Tutor was told.` : `“${appeal.title}” is back. The Tutor was told.`) : "The appeal was rejected. The Tutor was told the reason."));

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-ink">{appeal.title}</p>
        {ofAccount && <Badge tone="danger">Tutor account</Badge>}
        <Badge tone="neutral">Appeal {appeal.number} of 2</Badge>
      </div>
      <p className="text-caption-md text-muted">
        {ofAccount ? `${appeal.email} · ${appeal.contentCount} ${appeal.contentCount === 1 ? "item" : "items"} taken down with the account` : `By ${appeal.tutorName || "a Tutor"}`} · sent {formatTimeAgo(appeal.createdAt)} · removed on {formatDate(appeal.removedAt)}
      </p>
      <div className="rounded-control border border-line bg-neutral-bg/50 p-3 text-body-md">
        <p className="text-caption-md font-semibold text-muted">Why it was removed</p>
        <p className="text-ink">{appeal.removalReason || "No reason recorded."}</p>
        <p className="mt-2 text-caption-md font-semibold text-muted">The Tutor&apos;s appeal</p>
        <p className="text-ink">{appeal.message}</p>
      </div>
      {appeal.suspendedBefore && <Alert tone="info">This account was already suspended before it was removed. Accepting brings the content back, but the account stays suspended until you reactivate it in Users.</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
        <>
          <TextAreaField label="Reason for your decision" required rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} hint="The Tutor reads this reason." />
          <div className="flex flex-wrap gap-2">
            <Button loading={busy === "Restore"} onClick={() => decide("Restore")}>
              {ofAccount ? "Restore account and content" : "Restore content"}
            </Button>
            <Button variant="danger" loading={busy === "Reject"} onClick={() => decide("Reject")}>
              Keep removed
            </Button>
          </div>
        </>
    </Card>
  );
}
