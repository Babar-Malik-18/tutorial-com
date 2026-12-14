"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ShieldCheck, UserPlus } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { WARNING_LIMIT, stageById, warningStage, workLabel } from "@/lib/governance";
import { Alert, Badge, EmptyState, PageHeader, ProgressBar, Skeleton } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";

/**
 * Content Checkers for the Admin (owner's decisions, 2026-12-13; no super admin): each Checker's workload against the limit
 * of 5 items, reviews done and warnings. Each warning is one point with a reason: 1 Warning (yellow), 2 Critical (orange),
 * 3 Serious (red), and the 4th suspends the Checker (dark red). The Admin removes warnings on the Staff page.
 */
export function CheckersManager() {
  const { user } = useSession();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [warning, setWarning] = useState(null); // the Checker being warned
  const [history, setHistory] = useState(null); // the Checker whose warnings are open

  const load = useCallback(async () => {
    try {
      setData(await api.team.listCheckers(user));
      setError(null);
    } catch (e) {
      setError(e.message || "The Checkers could not be loaded.");
    }
  }, [user]);
  useEffect(() => {
    let live = true;
    api.team.listCheckers(user).then(
      (d) => live && setData(d),
      (e) => live && setError(e.message || "The Checkers could not be loaded."),
    );
    return () => {
      live = false;
    };
  }, [user]);

  const limit = data?.limit ?? 5;
  const warningLimit = data?.warningLimit ?? WARNING_LIMIT;
  const columns = [
    {
      key: "name",
      header: "Content Checker",
      render: (c) => (
        <div>
          <p className="font-medium text-ink">{c.name}</p>
          <p className="text-caption-md text-muted">{c.email}</p>
        </div>
      ),
    },
    {
      key: "load",
      header: "Reviewing now",
      render: (c) => (
        <div className="min-w-32">
          <p className="text-body-md text-ink">
            {c.load} / {limit} {c.courseFull ? <Badge tone="info">Reviewing a course</Badge> : c.load >= limit && <Badge tone="warning">Full</Badge>}
          </p>
          {(c.courses > 0 || c.videos > 0) && <p className="text-caption-md text-muted">{workLabel(c).split(" · ")[1]}</p>}
          <ProgressBar value={(c.load / limit) * 100} label={`${c.name}: ${c.load} of ${limit}`} />
        </div>
      ),
    },
    { key: "reviewed", header: "Reviewed", render: (c) => c.reviewed },
    {
      key: "warnings",
      header: "Warnings",
      render: (c) => (
        <button type="button" className="underline-offset-2 hover:underline" onClick={() => setHistory(c)} aria-label={`Warnings for ${c.name}: ${c.warnings} of ${warningLimit}, ${stageById(c.warningStage ?? warningStage(c.warnings).id).label}`}>
          <Badge tone={stageById(c.warningStage ?? warningStage(c.warnings).id).tone}>
            {c.warnings ? `${stageById(c.warningStage ?? warningStage(c.warnings).id).label} · ${c.warnings}/${warningLimit}` : "None"}
          </Badge>
        </button>
      ),
    },
    { key: "status", header: "Status", render: (c) => (c.suspended ? <Badge tone="severe">Suspended</Badge> : c.available ? <Badge tone="success">Available</Badge> : <Badge tone="warning">Full</Badge>) },
    {
      key: "action",
      header: <span className="sr-only">Actions</span>,
      render: (c) => (
        <div className="flex flex-wrap justify-end gap-2">
          {c.warnings > 0 && (
            <Button size="sm" variant={c.suspended ? "primary" : "secondary"} href={`/admin/staff?member=${encodeURIComponent(c.id)}`} aria-label={`Manage warnings of ${c.name}`}>
              {c.suspended ? "Decide" : "Manage"}
            </Button>
          )}
          {!c.suspended && (
            <Button size="sm" variant="secondary" onClick={() => setWarning(c)} aria-label={`Give ${c.name} a warning`}>
              <AlertTriangle className="size-4" aria-hidden="true" /> Warn
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Content Checkers"
        description={`Each Checker reviews at most ${limit} items at a time. Every warning is one point: 1 Warning, 2 Critical, 3 Serious, and the ${warningLimit}th suspends them. Removing a warning lowers the level.`}
        actions={
          <Button href="/admin/staff">
            <UserPlus className="size-4" aria-hidden="true" /> Add or manage Checkers
          </Button>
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
        <Skeleton className="h-64 w-full rounded-card" />
      ) : data?.items.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No Content Checkers yet" description="Add Content Checkers on the Staff page." action={<Button href="/admin/staff">Open Staff</Button>} />
      ) : (
        data && <DataTable caption="Content Checkers" rows={data.items} columns={columns} />
      )}

      <WarnModal
        key={warning?.id ?? "none"}
        checker={warning}
        actor={user}
        warningLimit={warningLimit}
        onClose={() => setWarning(null)}
        onDone={async (result) => {
          setWarning(null);
          setNotice(result.suspended ? `4th warning recorded: the Checker is suspended and their reviews went back to Submitted. Remove a warning on the Staff page to lift it.` : `Warning recorded: ${stageById(result.warningStage).label} (${result.warnings} of ${warningLimit}). The Checker can read it.`);
          await load();
        }}
      />
      <WarningsModal key={history?.id ?? "none-history"} checker={history} actor={user} onClose={() => setHistory(null)} />
    </div>
  );
}

function WarnModal({ checker, actor, warningLimit, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!checker) return <Modal open={false} onClose={onClose} title="Give a warning" />;
  const next = warningStage((checker.warnings ?? 0) + 1);
  const submit = async () => {
    if (reason.trim().length < 10) return setError("Give a reason of at least 10 characters.");
    setBusy(true);
    try {
      onDone(await api.team.warnChecker(actor, checker.id, reason.trim()));
    } catch (e) {
      setError(e.details?.reason ?? e.message);
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Warn ${checker.name}`}
      description={`Each warning is one point. They have ${checker.warnings ?? 0} of ${warningLimit}; at ${warningLimit} they are suspended.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={busy} onClick={submit}>
            {next.id === "suspended" ? "Warn and suspend" : "Give warning"}
          </Button>
        </>
      }
    >
      <p className="mb-3 flex flex-wrap items-center gap-2 text-body-md text-ink">
        This becomes: <Badge tone={next.tone}>{next.id === "suspended" ? "Suspended (4th warning)" : next.label}</Badge>
      </p>
      {next.id === "suspended" && (
        <Alert tone="danger" className="mb-3">
          A 4th warning suspends this Checker at once: they are signed out and their reviews go back to Submitted.
        </Alert>
      )}
      <TextAreaField label="Reason for the warning" required rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} error={error} hint="Be specific, for example which review and what went wrong." />
    </Modal>
  );
}

function WarningsModal({ checker, actor, onClose }) {
  const [items, setItems] = useState(null);
  const id = checker?.id;
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    api.team.checkerWarnings(actor, id).then(
      (list) => live && setItems(list),
      () => live && setItems([]),
    );
    return () => {
      live = false;
    };
  }, [id, actor]);
  if (!checker) return <Modal open={false} onClose={onClose} title="Warnings" />;
  return (
    <Modal open onClose={onClose} title={`Warnings: ${checker.name}`}>
      {items === null ? (
        <Skeleton className="h-20 w-full" />
      ) : items.length === 0 ? (
        <p className="text-body-md text-muted">No warnings.</p>
      ) : (
        <ol className="divide-y divide-line rounded-control border border-line">
          {items.map((w) => (
            <li key={w.id} className="px-3 py-2 text-body-md">
              <p className="flex flex-wrap items-center gap-2 text-ink">
                <Badge tone={w.clearedAt ? "neutral" : stageById(w.level).tone}>{stageById(w.level).label}</Badge>
                {w.reason}
              </p>
              <p className="text-caption-md text-muted">
                {w.adminName || "An administrator"} · {formatDate(w.createdAt)}
                {w.clearedAt ? ` · removed: ${w.clearReason}` : " · active"}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
