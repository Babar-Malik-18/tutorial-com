"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useNewestNotice } from "@/lib/hooks";
import { SEVERITY, opinionLabel, reasonLabel, severityLabel, workLabel } from "@/lib/governance";
import { formatDate, formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { SelectField, TextAreaField } from "@/components/ui/Field";
import { Modal, Tabs } from "@/components/ui/interactive";

const publicHref = (item) => (item.type === "Course" ? `/courses/${item.contentId}` : `/videos/${item.contentId}`);
const ACTION_TEXT = { allowed: "allowed it", warned: "warned the Tutor", removed: "removed it" };
const TABS = [{ id: "all", label: "All" }, ...SEVERITY.toReversed().map((s) => ({ id: s.id, label: `${s.label} (${s.atLeast}+)` }))];

/**
 * Reported content, like YouTube (owner's decisions, 2026-12-13; there is no super admin: the Admin decides).
 * Items with 5 or more unreviewed reports, in lists: Warning (5+, yellow), Critical (50+, orange) and Serious (100+, red),
 * plus All. The Admin may ask a Content Checker for an opinion, then allows it, warns the Tutor (it stays up) or removes
 * it, always with a reason; the Tutor can appeal a removal twice.
 */
export function ReportsManager() {
  const { user } = useSession();
  const news = useNewestNotice(user.id); // a new notification may be about this list: load it again
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState("all");

  const load = useCallback(async () => {
    try {
      setData(await api.moderation.cases(user));
      setError(null);
    } catch (e) {
      setError(e.message || "Reports could not be loaded.");
    }
  }, [user]);
  useEffect(() => {
    let live = true;
    api.moderation.cases(user).then(
      (d) => live && setData(d),
      (e) => live && setError(e.message || "Reports could not be loaded."),
    );
    return () => {
      live = false;
    };
  }, [user, news]);

  const done = async (text) => {
    setOpenId(null);
    setNotice(text);
    await load();
  };
  const items = (data?.items ?? []).filter((i) => tab === "all" || i.level === tab);
  const { shown: pageItems, pager } = usePaged(items, 8, tab);
  const counts = { all: data?.items.length, ...(data?.counts ?? {}) };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Reports" description="Content reported 5 or more times, most severe first: Warning (5+ reports), Critical (50+) and Serious (100+). Ask a Content Checker for an opinion if you like, then allow it, warn the Tutor or remove it, with a reason." />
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
      <Tabs label="Severity" value={tab} onChange={setTab} tabs={TABS.map((t) => ({ ...t, count: data ? (counts[t.id] ?? 0) : undefined }))} className="mb-4" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {!data && !error ? (
          <Skeleton className="h-48 w-full rounded-card" />
        ) : items.length === 0 ? (
          <EmptyState icon={Flag} title="Nothing to review" description={tab === "all" ? "No content has 5 or more new reports right now." : `No ${severityLabel(tab)?.label.toLowerCase()} reports right now.`} />
        ) : (
          <>
          <ul data-paged className="flex scroll-mt-24 flex-col gap-3" aria-label="Reported content">
            {pageItems.map((item) => {
              const level = severityLabel(item.level);
              return (
                <li key={item.id}>
                  <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                        {level && <Badge tone={level.tone}>{level.label}</Badge>}
                        {item.title}
                        <Badge tone="neutral">{item.type}</Badge>
                      </p>
                      <p className="text-caption-md text-muted">
                        By {item.tutorName || "a Tutor"} · {item.pending} new reports, {item.total} in total · last {formatTimeAgo(item.lastReportAt)}
                        {item.warned ? ` · Tutor warned ${item.warned} time${item.warned === 1 ? "" : "s"}` : ""}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-1">
                        {Object.entries(item.reasons).map(([reason, n]) => (
                          <Badge key={reason} tone="neutral">
                            {reasonLabel(reason)}: {n}
                          </Badge>
                        ))}
                      </p>
                      {item.forwardedTo && (
                        <p className="mt-1 text-caption-md text-body">
                          {item.opinion ? (
                            <>
                              <strong>{item.forwardedTo.name}</strong> recommends: <strong>{opinionLabel(item.opinion.recommendation)}</strong>. {item.opinion.note}
                            </>
                          ) : (
                            <>Waiting for {item.forwardedTo.name}&apos;s opinion (asked {formatTimeAgo(item.forwardedAt)}).</>
                          )}
                        </p>
                      )}
                      {item.lastAction && (
                        <p className="mt-1 text-caption-md text-muted">
                          Last time the administrator {ACTION_TEXT[item.lastAction] ?? item.lastAction} ({formatDate(item.lastActionAt)}): {item.lastActionReason}
                        </p>
                      )}
                    </div>
                    <Button size="sm" onClick={() => setOpenId(item.id)} aria-label={`Review reports for ${item.title}`}>
                      Review
                    </Button>
                  </Card>
                </li>
              );
            })}
          </ul>
          <Pagination {...pager} label="Report pages" className="mt-4" />
          </>
        )}
      </div>
      <CaseModal key={openId ?? "none"} id={openId} actor={user} onClose={() => setOpenId(null)} onDone={done} />
    </div>
  );
}

function CaseModal({ id, actor, onClose, onDone }) {
  const [detail, setDetail] = useState(null);
  const [checkers, setCheckers] = useState([]);
  const [checkerId, setCheckerId] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    api.moderation.caseDetail(actor, id).then(
      (d) => live && setDetail(d),
      (e) => live && setError(e.message),
    );
    api.team.listCheckers(actor).then(
      (d) => live && setCheckers(d.items.filter((c) => !c.suspended)),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [id, actor]);
  if (!id) return <Modal open={false} onClose={onClose} title="Reports" />;

  const act = async (kind, run, text) => {
    if (reason.trim().length < 10) return setError("Give a reason of at least 10 characters.");
    setBusy(kind);
    setError(null);
    try {
      await run();
      onDone(text);
    } catch (e) {
      setError(e.details?.reason ?? e.message);
      setBusy(null);
    }
  };
  const level = detail ? severityLabel(detail.level) : null;
  const forward = async () => {
    if (!checkerId) return setError("Choose a Content Checker.");
    setBusy("forward");
    setError(null);
    try {
      const updated = await api.moderation.forward(actor, id, { checkerId, note: note.trim() });
      onDone(`Sent to ${updated?.forwardedTo?.name ?? "the Content Checker"} for an opinion. You still decide.`);
    } catch (e) {
      setError(e.details?.checkerId ?? e.message);
      setBusy(null);
    }
  };

  return (
    <Modal open size="lg" onClose={onClose} title={detail ? `Reports: ${detail.title}` : "Reports"} description={detail ? `${detail.pending} new reports, ${detail.total} in total. Reporters stay anonymous.` : undefined}>
      <div className="flex flex-col gap-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {!detail ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {level && <Badge tone={level.tone}>{level.label}</Badge>}
              <Button variant="secondary" size="sm" href={publicHref(detail)} target="_blank">
                Open the content
              </Button>
            </div>
            {detail.forwardedTo && (
              <Alert tone={detail.opinion ? "info" : "warning"} title={detail.opinion ? `${detail.forwardedTo.name} recommends: ${opinionLabel(detail.opinion.recommendation)}` : `Waiting for ${detail.forwardedTo.name}`}>
                {detail.opinion ? detail.opinion.note : "You asked this Content Checker for an opinion. You can still decide now."}
              </Alert>
            )}
            <ol className="max-h-64 divide-y divide-line overflow-y-auto rounded-control border border-line" aria-label="Recent reports">
              {detail.reports.length === 0 && <li className="px-3 py-2 text-body-md text-muted">No new reports since the last decision.</li>}
              {detail.reports.map((r) => (
                <li key={r.id} className="px-3 py-2 text-body-md">
                  <p className="font-medium text-ink">
                    {reasonLabel(r.reason)}
                    {r.lessonTitle ? ` · lesson “${r.lessonTitle}”` : ""}
                  </p>
                  {r.details && <p className="text-body">{r.details}</p>}
                  <p className="text-caption-md text-muted">{formatTimeAgo(r.createdAt)}</p>
                </li>
              ))}
            </ol>
            <details className="rounded-control border border-line px-3 py-2">
              <summary className="cursor-pointer text-body-md font-semibold text-ink">Ask a Content Checker for an opinion</summary>
              <div className="mt-3 flex flex-col gap-3">
                <SelectField label="Content Checker" value={checkerId} onChange={(e) => setCheckerId(e.target.value)} options={[{ value: "", label: "Choose…" }, ...checkers.map((c) => ({ value: c.id, label: `${c.name} (${workLabel(c)})` }))]} />
                <TextAreaField label="Note for the Checker (optional)" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                <Button variant="secondary" className="self-start" loading={busy === "forward"} onClick={forward}>
                  Forward to Checker
                </Button>
              </div>
            </details>
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <TextAreaField label="Reason for your decision" required rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} hint="Required. When you warn the Tutor or remove the content, the Tutor reads this reason; a removal can be appealed." />
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" loading={busy === "allow"} onClick={() => act("allow", () => api.moderation.allow(actor, id, reason.trim()), "Allowed. The reports were closed and the content stays up.")}>
                  Allow
                </Button>
                <Button variant="secondary" loading={busy === "warn"} onClick={() => act("warn", () => api.moderation.warnTutor(actor, id, reason.trim()), "The Tutor was warned with your reason. The content stays up and the reports were closed.")}>
                  Warn the Tutor
                </Button>
                <Button variant="danger" loading={busy === "remove"} onClick={() => act("remove", () => api.moderation.remove(actor, id, reason.trim()), "Removed. The Tutor was told the reason and can appeal.")}>
                  Remove content
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
