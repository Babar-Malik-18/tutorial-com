"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ShieldCheck, UserPlus } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Alert, Badge, EmptyState, PageHeader, ProgressBar, Skeleton } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";

/**
 * Content Checkers for the Admins (owner's decisions, 2026-12-13): each Checker's workload against the limit of 5 items,
 * reviews done and warnings. Admins give a warning with a reason (the Checker sees it; at 3 the super admin decides) but
 * don't hire, suspend or remove Checkers: they ask the super admin for more.
 */
export function CheckersManager() {
  const { user } = useSession();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [warning, setWarning] = useState(null); // the Checker being warned
  const [history, setHistory] = useState(null); // the Checker whose warnings are open
  const [asking, setAsking] = useState(false);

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
        <button type="button" className="underline-offset-2 hover:underline" onClick={() => setHistory(c)} aria-label={`Warnings for ${c.name}: ${c.warnings}`}>
          <Badge tone={c.warnings >= warningLimit ? "danger" : c.warnings ? "warning" : "neutral"}>
            {c.warnings} / {warningLimit}
          </Badge>
        </button>
      ),
    },
    { key: "status", header: "Status", render: (c) => (c.suspended ? <Badge tone="danger">Suspended</Badge> : c.available ? <Badge tone="success">Available</Badge> : <Badge tone="warning">Full</Badge>) },
    {
      key: "action",
      header: <span className="sr-only">Actions</span>,
      render: (c) => (
        <Button size="sm" variant="secondary" onClick={() => setWarning(c)} aria-label={`Give ${c.name} a warning`}>
          <AlertTriangle className="size-4" aria-hidden="true" /> Warn
        </Button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Content Checkers"
        description={`Each Checker reviews at most ${limit} items at a time. Give a warning when needed; the super admin hires, removes and manages Checkers.`}
        actions={
          user.superAdmin ? (
            <Button href="/admin/staff">Manage staff</Button>
          ) : (
            <Button onClick={() => setAsking(true)}>
              <UserPlus className="size-4" aria-hidden="true" /> Request more Checkers
            </Button>
          )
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
        <EmptyState icon={ShieldCheck} title="No Content Checkers yet" description="Ask the super admin to add Content Checkers." />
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
          setNotice(result.needsDecision ? `Warning recorded. This Checker now has ${result.warnings} warnings, so the super admin was asked to decide.` : `Warning recorded (${result.warnings} of ${warningLimit}). The Checker can read it.`);
          await load();
        }}
      />
      <WarningsModal key={history?.id ?? "none-history"} checker={history} actor={user} onClose={() => setHistory(null)} />
      <RequestCheckersModal
        key={asking ? "asking" : "closed"}
        open={asking}
        actor={user}
        onClose={() => setAsking(false)}
        onSent={() => {
          setAsking(false);
          setNotice("Your request was sent to the super admin.");
        }}
      />
    </div>
  );
}

function WarnModal({ checker, actor, warningLimit, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!checker) return <Modal open={false} onClose={onClose} title="Give a warning" />;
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
      description={`They will see the reason. At ${warningLimit} active warnings the super admin decides whether to keep them.`}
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
              <p className="text-ink">{w.reason}</p>
              <p className="text-caption-md text-muted">
                {w.adminName || "An administrator"} · {formatDate(w.createdAt)}
                {w.clearedAt ? ` · cleared by the super admin: ${w.clearReason}` : " · active"}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

function RequestCheckersModal({ open, actor, onClose, onSent }) {
  const [count, setCount] = useState("1");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const n = Number(count);
    const found = {};
    if (!(Number.isInteger(n) && n >= 1 && n <= 20)) found.count = "Ask for 1 to 20 Checkers.";
    if (message.trim().length < 10) found.message = "Explain why (at least 10 characters).";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.team.sendRequest(actor, { kind: "checkers", count: n, message: message.trim() });
      onSent();
    } catch (e) {
      setErrors(e.details && Object.keys(e.details).length ? e.details : { form: e.message });
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request more Content Checkers"
      description="The super admin hires and adds Checkers. Say how many you need and why."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={submit}>
            Send request
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        <TextField label="How many Checkers?" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} error={errors.count} />
        <TextAreaField label="Why?" rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} error={errors.message} hint="For example: every Checker is full and the queue keeps growing." />
      </div>
    </Modal>
  );
}
