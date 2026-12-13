"use client";

import { useCallback, useEffect, useState } from "react";
import { Flag, Star } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { MODERATION, reasonLabel } from "@/lib/governance";
import { formatDate, formatTimeAgo } from "@/lib/format";
import { Alert, Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { SelectField, TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";

const publicHref = (item) => (item.type === "Course" ? `/courses/${item.contentId}` : `/videos/${item.contentId}`);

/**
 * Reported content, like YouTube (owner's decisions, 2026-12-13).
 * Admins: items with more than 5 reports, or forwarded by the super admin (first priority). They allow the item or remove it,
 * always with a reason; the Tutor can appeal a removal.
 * The super admin: only items with more than 50 reports, once per 50 reports. They forward an item to an Admin or skip it
 * (the Admins handle it as usual). Over 1000 reports an item can't be skipped.
 */
export function ReportsManager() {
  const { user } = useSession();
  const superView = Boolean(user.superAdmin);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [admins, setAdmins] = useState([]);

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
    if (user.superAdmin) api.moderation.admins(user).then((list) => live && setAdmins(list), () => {});
    return () => {
      live = false;
    };
  }, [user]);

  const thresholds = data?.thresholds ?? MODERATION;
  const done = async (text) => {
    setOpenId(null);
    setNotice(text);
    await load();
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Reports"
        description={
          superView
            ? `Content with more than ${thresholds.superAdmin} reports. Forward it to an Admin (it becomes their first priority) or skip it. Over ${thresholds.noSkip} reports it stays here until forwarded.`
            : `Content reported more than ${thresholds.admin} times, and items the super admin forwarded to you first. Allow it or remove it, with a reason.`
        }
      />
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
      {!data && !error ? (
        <Skeleton className="h-48 w-full rounded-card" />
      ) : data?.items.length === 0 ? (
        <EmptyState icon={Flag} title="Nothing to review" description={superView ? `No content has more than ${thresholds.superAdmin} reports.` : `No content has more than ${thresholds.admin} reports right now.`} />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Reported content">
          {data?.items.map((item) => (
            <li key={item.id}>
              <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                    {item.priority && (
                      <Badge tone="danger">
                        <Star className="size-3" aria-hidden="true" /> First priority
                      </Badge>
                    )}
                    {item.title}
                    <Badge tone="neutral">{item.type}</Badge>
                  </p>
                  <p className="text-caption-md text-muted">
                    By {item.tutorName || "a Tutor"} · {item.total} reports in total, {item.pending} new · last {formatTimeAgo(item.lastReportAt)}
                    {item.assignedAdmin && !item.priority ? ` · forwarded to ${item.assignedAdmin.name}` : ""}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {Object.entries(item.reasons).map(([reason, n]) => (
                      <Badge key={reason} tone="warning">
                        {reasonLabel(reason)}: {n}
                      </Badge>
                    ))}
                  </p>
                  {item.lastAction && (
                    <p className="mt-1 text-caption-md text-muted">
                      Last time an Admin {item.lastAction} it ({formatDate(item.lastActionAt)}): {item.lastActionReason}
                    </p>
                  )}
                </div>
                <Button size="sm" onClick={() => setOpenId(item.id)} aria-label={`Review reports for ${item.title}`}>
                  Review
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <CaseModal key={openId ?? "none"} id={openId} actor={user} superView={superView} admins={admins} onClose={() => setOpenId(null)} onDone={done} />
    </div>
  );
}

function CaseModal({ id, actor, superView, admins, onClose, onDone }) {
  const [detail, setDetail] = useState(null);
  const [reason, setReason] = useState("");
  const [adminId, setAdminId] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    api.moderation.caseDetail(actor, id).then(
      (d) => live && setDetail(d),
      (e) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [id, actor]);
  if (!id) return <Modal open={false} onClose={onClose} title="Reports" />;

  const act = async (kind, run, text) => {
    setBusy(kind);
    setError(null);
    try {
      await run();
      onDone(text);
    } catch (e) {
      setError(e.details?.reason ?? e.details?.adminId ?? e.message);
      setBusy(null);
    }
  };
  const needReason = (kind, run, text) => (reason.trim().length < 10 ? setError("Give a reason of at least 10 characters.") : act(kind, run, text));

  return (
    <Modal open size="lg" onClose={onClose} title={detail ? `Reports: ${detail.title}` : "Reports"} description={detail ? `${detail.total} reports in total, ${detail.pending} new. Reporters stay anonymous.` : undefined}>
      <div className="flex flex-col gap-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {!detail ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <Button variant="secondary" size="sm" className="self-start" href={publicHref(detail)} target="_blank">
              Open the content
            </Button>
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
            {superView ? (
              <div className="flex flex-col gap-3 border-t border-line pt-4">
                <SelectField label="Forward to administrator" value={adminId} onChange={(e) => setAdminId(e.target.value)} options={[{ value: "", label: "Choose an administrator" }, ...admins.map((a) => ({ value: a.id, label: a.name }))]} />
                <div className="flex flex-wrap gap-2">
                  <Button loading={busy === "forward"} onClick={() => (adminId ? act("forward", () => api.moderation.forward(actor, id, adminId), "Forwarded. It is now that administrator's first priority.") : setError("Choose an administrator."))}>
                    Forward
                  </Button>
                  <Button variant="secondary" disabled={detail.cannotSkip} loading={busy === "skip"} onClick={() => act("skip", () => api.moderation.skip(actor, id), "Skipped. The administrators handle it as usual.")}>
                    Skip
                  </Button>
                </div>
                {detail.cannotSkip && <p className="text-caption-md text-muted">More than {MODERATION.noSkip} reports: this can&apos;t be skipped. Forward it to an administrator.</p>}
              </div>
            ) : (
              <div className="flex flex-col gap-3 border-t border-line pt-4">
                <TextAreaField label="Reason for your decision" required rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} hint="Required. If you remove it, the Tutor reads this reason and can appeal." />
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" loading={busy === "allow"} onClick={() => needReason("allow", () => api.moderation.allow(actor, id, reason.trim()), "Allowed. The reports were closed and the content stays up.")}>
                    Allow
                  </Button>
                  <Button variant="danger" loading={busy === "remove"} onClick={() => needReason("remove", () => api.moderation.remove(actor, id, reason.trim()), "Removed. The Tutor was told the reason and can appeal.")}>
                    Remove content
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
