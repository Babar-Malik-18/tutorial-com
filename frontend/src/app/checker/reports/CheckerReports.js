"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useNewestNotice } from "@/lib/hooks";
import { OPINIONS, opinionLabel, reasonLabel, severityLabel } from "@/lib/governance";
import { formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { RadioCards, TextAreaField } from "@/components/ui/Field";

const publicHref = (item) => (item.type === "Course" ? `/courses/${item.contentId}` : `/videos/${item.contentId}`);

/**
 * Reported content the Admin forwarded to this Content Checker. The Checker recommends allowing it, warning the Tutor or
 * removing it, with a note; the Admin reads the opinion and decides (D3: the Checker recommends, the Admin decides).
 */
const NO_ITEMS = [];

export function CheckerReports() {
  const { user } = useSession();
  const news = useNewestNotice(user.id); // a new notification may be about this list: load it again
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const { shown: pageItems, pager } = usePaged(items ?? NO_ITEMS, 5);

  const load = useCallback(async () => {
    try {
      setItems(await api.moderation.assigned(user));
    } catch (e) {
      setError(e.message || "Reports could not be loaded.");
    }
  }, [user]);
  useEffect(() => {
    let live = true;
    api.moderation.assigned(user).then(
      (list) => live && setItems(list),
      (e) => live && setError(e.message || "Reports could not be loaded."),
    );
    return () => {
      live = false;
    };
  }, [user, news]);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Reports to review" description="Reported content the administrator asked you about. Read the reports, open the content, and recommend what to do. The administrator decides." />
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
      {items === null && !error ? (
        <Skeleton className="h-48 w-full rounded-card" />
      ) : items?.length === 0 ? (
        <EmptyState icon={Flag} title="No reports for you" description="When the administrator asks for your opinion on reported content, it appears here." />
      ) : (
        <>
        <ul data-paged className="flex scroll-mt-24 flex-col gap-4" aria-label="Reports to review">
          {pageItems.map((item) => (
            <li key={item.id}>
              <OpinionCard
                item={item}
                actor={user}
                onSaved={async (text) => {
                  setNotice(text);
                  await load();
                }}
              />
            </li>
          ))}
        </ul>
        <Pagination {...pager} label="Report pages" className="mt-4" />
        </>
      )}
    </div>
  );
}

function OpinionCard({ item, actor, onSaved }) {
  const [recommendation, setRecommendation] = useState(item.opinion?.recommendation ?? "");
  const [note, setNote] = useState(item.opinion?.note ?? "");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const level = severityLabel(item.level);
  const save = async () => {
    if (!recommendation) return setError("Choose what you recommend.");
    if (note.trim().length < 10) return setError("Explain your opinion in at least 10 characters.");
    setBusy(true);
    setError(null);
    try {
      await api.moderation.giveOpinion(actor, item.id, { recommendation, note: note.trim() });
      onSaved(`Your opinion on “${item.title}” was sent to the administrator.`);
    } catch (e) {
      setError(e.details?.note ?? e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card as="article" className="flex flex-col gap-3 p-4" aria-label={item.title}>
      <div className="flex flex-wrap items-center gap-2">
        {level && <Badge tone={level.tone}>{level.label}</Badge>}
        <h2 className="font-semibold text-ink">{item.title}</h2>
        <Badge tone="neutral">{item.type}</Badge>
        <Button size="sm" variant="secondary" href={publicHref(item)} target="_blank">
          Open the content
        </Button>
      </div>
      <p className="text-caption-md text-muted">
        By {item.tutorName || "a Tutor"} · {item.pending} new reports · asked {formatTimeAgo(item.forwardedAt)}
      </p>
      {item.forwardNote && (
        <p className="text-body-md text-body">
          <strong>Administrator&apos;s note:</strong> {item.forwardNote}
        </p>
      )}
      <ol className="max-h-48 divide-y divide-line overflow-y-auto rounded-control border border-line" aria-label={`Reports for ${item.title}`}>
        {item.reports.map((r) => (
          <li key={r.id} className="px-3 py-2 text-body-md">
            <p className="font-medium text-ink">{reasonLabel(r.reason)}</p>
            {r.details && <p className="text-body">{r.details}</p>}
          </li>
        ))}
      </ol>
      {item.opinion && <Alert tone="info">You recommended: {opinionLabel(item.opinion.recommendation)}. You can change it until the administrator decides.</Alert>}
      <RadioCards legend="Your recommendation" name={`opinion-${item.id}`} columns={3} value={recommendation} onChange={setRecommendation} options={OPINIONS.map((o) => ({ value: o.id, label: o.label }))} />
      <TextAreaField label="Why" required rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} error={error} hint="The administrator reads this before deciding." />
      <Button className="self-start" loading={busy} onClick={save}>
        Send opinion
      </Button>
    </Card>
  );
}
