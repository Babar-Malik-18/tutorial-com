"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ShieldCheck, UserPlus } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { WARNING_LEVELS, warningLevel } from "@/lib/governance";
import { Alert, Badge, EmptyState, PageHeader, ProgressBar, Skeleton } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { RadioCards, TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";

/**
 * Content Checkers for the Admin (owner's decisions, 2026-12-13; no super admin): each Checker's workload against the limit
 * of 5 items, reviews done and warnings. The Admin gives a warning, a serious warning or a critical warning with a reason;
 * the Checker sees it. At 3 points the Admin decides on the Staff page to keep them (clearing the warnings) or remove them.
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
  const warningLimit = data?.warningLimit ?? 3;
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
            {c.load} / {limit} {c.load >= limit && <Badge tone="warning">Full</Badge>}
          </p>
          <ProgressBar value={(c.load / limit) * 100} label={`${c.name}: ${c.load} of ${limit}`} />
        </div>
      ),
    },
    { key: "reviewed", header: "Reviewed", render: (c) => c.reviewed },
    {
      key: "warnings",
      header: "Warnings",
      render: (c) => (
        <button type="button" className="underline-offset-2 hover:underline" onClick={() => setHistory(c)} aria-label={`Warnings for ${c.name}: ${c.warnings}, ${c.warningPoints ?? c.warnings} of ${warningLimit} points`}>
          <Badge tone={c.needsDecision ? "danger" : c.warnings ? "warning" : "neutral"}>
            {c.warningPoints ?? c.warnings} / {warningLimit} pts
          </Badge>
        </button>
      ),
    },
    { key: "status", header: "Status", render: (c) => (c.suspended ? <Badge tone="danger">Suspended</Badge> : c.available ? <Badge tone="success">Available</Badge> : <Badge tone="warning">Full</Badge>) },
    {
      key: "action",
      header: <span className="sr-only">Actions</span>,
      render: (c) => (
        <div className="flex flex-wrap justify-end gap-2">
          {c.needsDecision && (
            <Button size="sm" href={`/admin/staff?member=${encodeURIComponent(c.id)}`} aria-label={`Decide about ${c.name}`}>
              Decide
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => setWarning(c)} aria-label={`Give ${c.name} a warning`}>
            <AlertTriangle className="size-4" aria-hidden="true" /> Warn
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Content Checkers"
        description={`Each Checker reviews at most ${limit} items at a time. Warn by level when needed: warning 1 point, serious 2, critical 3. At ${warningLimit} points you decide whether they stay.`}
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
          setNotice(result.needsDecision ? `Warning recorded. This Checker now has ${result.warningPoints} warning points: decide on the Staff page whether to keep or remove them.` : `Warning recorded (${result.warningPoints} of ${warningLimit} points). The Checker can read it.`);
          await load();
        }}
      />
      <WarningsModal key={history?.id ?? "none-history"} checker={history} actor={user} onClose={() => setHistory(null)} />
    </div>
  );
}

function WarnModal({ checker, actor, warningLimit, onClose, onDone }) {
  const [level, setLevel] = useState("warning");
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!checker) return <Modal open={false} onClose={onClose} title="Give a warning" />;
  const submit = async () => {
    if (reason.trim().length < 10) return setError("Give a reason of at least 10 characters.");
    setBusy(true);
    try {
      onDone(await api.team.warnChecker(actor, checker.id, reason.trim(), level));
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
      description={`They will see the level and the reason. At ${warningLimit} active points you decide whether to keep them.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={busy} onClick={submit}>
            Give warning
          </Button>
        </>
      }
    >
      <RadioCards
        legend="Warning level"
        name="warning-level"
        columns={1}
        value={level}
        onChange={setLevel}
        options={WARNING_LEVELS.map((l) => ({ value: l.id, label: `${l.label} (${l.points} point${l.points === 1 ? "" : "s"})`, description: { warning: "A small mistake, for example a late review.", serious: "A clear failure, for example approving content with mistakes.", critical: "A severe breach, for example misuse of a Tutor's content." }[l.id] }))}
      />
      <TextAreaField className="mt-4" label="Reason for the warning" required rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} error={error} hint="Be specific, for example which review and what went wrong." />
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
                <Badge tone={warningLevel(w.level).tone}>{warningLevel(w.level).label}</Badge>
                {w.reason}
              </p>
              <p className="text-caption-md text-muted">
                {w.adminName || "An administrator"} · {formatDate(w.createdAt)}
                {w.clearedAt ? ` · cleared: ${w.clearReason}` : " · active"}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
