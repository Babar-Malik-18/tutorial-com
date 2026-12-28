"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ClipboardList, Copy, KeyRound, ShieldCheck, UserPlus, Users, Wallet } from "lucide-react";
import { WARNING_LIMIT, stageById } from "@/lib/governance";
import { StaffRequests } from "./StaffRequests";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useNewestNotice } from "@/lib/hooks";
import { formatDate, formatMoney, formatTimeAgo } from "@/lib/format";
import { passwordIssues } from "@/lib/validation";
import { Alert, Badge, EmptyState, KpiCard, PageHeader, Skeleton } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { TextAreaField, TextField } from "@/components/ui/Field";
import { Modal, Tabs } from "@/components/ui/interactive";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";

const SECTIONS = [
  { id: "all", label: "Content Checkers" },
  { id: "removed", label: "Removed" },
  { id: "requests", label: "Requests" },
];
const SORTS = [
  { value: "name", label: "Name (A–Z)" },
  { value: "newest", label: "Newest first" },
  { value: "salary", label: "Salary (highest first)" },
  { value: "active", label: "Most active (30 days)" },
  { value: "reviewed", label: "Most reviews" },
];
const STATUS_FILTER = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];
const BLANK = { name: "", email: "", password: "", salary: "" };

const statusOf = (m) => (m.removedAt ? "removed" : m.suspendedAt ? "suspended" : "active");
const sectionOf = (m) => (m.removedAt ? "removed" : "all");
/** "1,250.00" or "1250" → 125000 cents; "" → null. Returns undefined when it is not a valid amount. */
const toMinor = (text) => {
  const clean = String(text ?? "").replace(/[,$\s]/g, "");
  if (clean === "") return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return undefined;
  return Math.round(Number(clean) * 100);
};
const salaryText = (minor) => (minor === null || minor === undefined ? "" : (minor / 100).toFixed(2));
const comparers = {
  name: (a, b) => a.name.localeCompare(b.name),
  newest: (a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  salary: (a, b) => (b.salaryMinor ?? -1) - (a.salaryMinor ?? -1),
  active: (a, b) => b.stats.actions30 - a.stats.actions30,
  reviewed: (a, b) => b.stats.reviewed - a.stats.reviewed,
};

function StatusBadge({ member }) {
  const status = statusOf(member);
  if (status === "removed") return <Badge tone="neutral">Removed</Badge>;
  if (status === "suspended") return <Badge tone="danger">Suspended</Badge>;
  return <Badge tone="success">Active</Badge>;
}

function CopyId({ id }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(id);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // clipboard unavailable: the id is still visible to select
        }
      }}
      className="inline-flex items-center gap-1 font-mono text-caption-md text-muted hover:text-ink"
      title="Copy the account ID"
      aria-label={`Copy account ID ${id}`}
    >
      {id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id} <Copy className="size-3" aria-hidden="true" />
      {copied && <span className="text-success-fg">Copied</span>}
    </button>
  );
}

/**
 * Staff management for the Admin (owner's decisions, 2026-12-12 and 2026-12-13; there is no super admin): the Content
 * Checkers, with search, filters and sorting; each one's account ID, salary, warnings and what they have been doing; add,
 * edit (name, sign-in email, salary), set a password, remove with a reason and restore; and the Checkers' requests.
 * ?section=requests opens the requests and ?member=<id> opens one Checker (links from notifications and the Checkers page).
 */
export function StaffManager() {
  const { user } = useSession();
  const news = useNewestNotice(user.id); // a new notification may be about this list: load it again
  const params = useSearchParams();
  const [staff, setStaff] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [section, setSection] = useState(() => (SECTIONS.some((s) => s.id === params.get("section")) ? params.get("section") : "all"));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("name");
  const [notice, setNotice] = useState(null);
  const [adding, setAdding] = useState(false);
  const [managingId, setManagingId] = useState(() => params.get("member"));
  const [pendingRequests, setPendingRequests] = useState(null);

  const load = useCallback(async () => {
    try {
      setStaff(await api.staff.list(user));
      setLoadError(null);
    } catch (e) {
      setLoadError(e.message || "The staff list could not be loaded.");
    }
  }, [user]);
  useEffect(() => {
    let live = true;
    api.staff.list(user).then(
      (list) => live && setStaff(list),
      (e) => live && setLoadError(e.message || "The staff list could not be loaded."),
    );
    api.staff.requests(user).then(
      (list) => live && setPendingRequests(list.filter((r) => r.status === "Pending").length),
      () => live && setPendingRequests(null),
    );
    return () => {
      live = false;
    };
  }, [user, news]);

  const rows = useMemo(() => {
    if (!staff) return [];
    return staff
      .filter((m) => (section === "all" ? !m.removedAt : sectionOf(m) === section))
      .filter((m) => matchesText(query, m.name, m.email, m.id) && (!status || statusOf(m) === status))
      .toSorted(comparers[sort]);
  }, [staff, section, query, status, sort]);

  if (!user?.roles?.includes("admin")) {
    return <EmptyState icon={ShieldCheck} title="Only administrators manage staff" action={<Button href="/">Back to home</Button>} />;
  }

  const active = (staff ?? []).filter((m) => !m.removedAt);
  const payroll = active.reduce((sum, m) => sum + (m.salaryMinor ?? 0), 0);
  const counts = { all: active.length, removed: (staff ?? []).filter((m) => m.removedAt).length, requests: pendingRequests ?? undefined };
  // Suspended at the 4th warning, or one step away (Serious): the Admin decides whether to remove warnings or the Checker.
  const toDecide = active.filter((m) => ["serious", "suspended"].includes(m.stats.warningStage));
  const managing = staff?.find((m) => m.id === managingId) ?? null;
  const saved = (member, text) => {
    setStaff((list) => list.map((m) => (m.id === member.id ? member : m)));
    setNotice({ tone: "success", text });
  };

  const columns = [
    {
      key: "name",
      header: "Name",
      render: (m) => (
        <div>
          <p className="font-medium text-ink">{m.name}</p>
          <p className="text-caption-md text-muted">{m.email}</p>
        </div>
      ),
    },
    { key: "id", header: "Account ID", render: (m) => <CopyId id={m.id} /> },
    { key: "status", header: "Status", render: (m) => <StatusBadge member={m} /> },
    { key: "salary", header: "Monthly salary", render: (m) => (m.salaryMinor === null ? <span className="text-muted">Not set</span> : formatMoney(m.salaryMinor)) },
    {
      key: "work",
      header: "Work",
      render: (m) => (
        <span className="text-caption-md text-body">
          {`${m.stats.reviewed} reviewed · ${m.stats.assigned} assigned now`}
        </span>
      ),
    },
    {
      key: "warnings",
      header: "Warnings",
      render: (m) => (
        <Badge tone={stageById(m.stats.warningStage ?? "none").tone}>{m.stats.warnings ? `${stageById(m.stats.warningStage).label} · ${m.stats.warnings}/${WARNING_LIMIT}` : "None"}</Badge>
      ),
    },
    { key: "last", header: "Last active", render: (m) => (m.stats.lastActiveAt ? <span title={formatDate(m.stats.lastActiveAt)}>{formatTimeAgo(m.stats.lastActiveAt)}</span> : <span className="text-muted">Never</span>) },
    {
      key: "action",
      header: <span className="sr-only">Actions</span>,
      render: (m) => (
        <Button size="sm" variant="secondary" onClick={() => setManagingId(m.id)} aria-label={`Manage ${m.name}`}>
          Manage
        </Button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Staff"
        description="Add, manage and remove Content Checkers, set their password and sign-in email, and see what each one is doing."
        actions={
          <Button onClick={() => setAdding(true)}>
            <UserPlus className="size-4" aria-hidden="true" /> Add Content Checker
          </Button>
        }
      />
      {notice && (
        <Alert tone={notice.tone} className="mb-4">
          {notice.text}
        </Alert>
      )}
      {loadError && (
        <Alert tone="danger" className="mb-4" title="Staff could not be loaded">
          {loadError}{" "}
          <button type="button" className="font-semibold underline" onClick={load}>
            Try again
          </button>
        </Alert>
      )}
      {toDecide.map((m) => (
        <Alert key={m.id} tone={m.stats.warningStage === "suspended" ? "danger" : "warning"} className="mb-4" title={m.stats.warningStage === "suspended" ? `${m.name} is suspended after ${m.stats.warnings} warnings` : `${m.name} has a serious warning (3 of ${WARNING_LIMIT})`}>
          <AlertTriangle className="mr-1 inline size-4" aria-hidden="true" />
          {m.stats.warningStage === "suspended" ? "Their reviews went back to Submitted. Remove a warning with a reason to lift the suspension, or remove them from staff." : "One more warning suspends this Content Checker. Review their warnings and remove any that no longer apply."}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setManagingId(m.id)}>
            Decide now
          </button>
        </Alert>
      ))}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={Users} label="Active Content Checkers" value={staff ? counts.all : "…"} />
        <KpiCard icon={AlertTriangle} label="Need a decision" value={staff ? toDecide.length : "…"} hint="Serious warning or suspended" />
        <KpiCard icon={ClipboardList} label="Open requests" value={pendingRequests ?? "…"} />
        <KpiCard icon={Wallet} label="Monthly payroll" value={staff ? formatMoney(payroll) : "…"} hint="Sum of the salaries set for active Checkers" />
      </div>
      <Tabs label="Staff sections" value={section} onChange={setSection} tabs={SECTIONS.map((s) => ({ ...s, count: staff ? counts[s.id] : undefined }))} className="mb-4" />
      {section === "requests" ? (
        <div role="tabpanel" aria-labelledby="tab-requests">
          <StaffRequests actor={user} staff={staff ?? []} onChanged={(n) => setPendingRequests(n)} onManage={setManagingId} />
        </div>
      ) : (
        <>
      <FilterBar
        search={{ value: query, onChange: setQuery, label: "Search Content Checkers", placeholder: "Name, email or account ID" }}
        filters={[
          { id: "status", label: "Status", value: status, onChange: setStatus, options: STATUS_FILTER },
          { id: "sort", label: "Sort by", value: sort, onChange: setSort, options: SORTS },
        ]}
        shown={rows.length}
        total={staff ? (section === "all" ? counts.all : counts[section]) : 0}
      />
      <div role="tabpanel" aria-labelledby={`tab-${section}`}>
        {staff ? <DataTable caption="Staff" rows={rows} columns={columns} empty={query || status ? "No Content Checkers match these filters." : "No Content Checkers in this section."} /> : !loadError && <Skeleton className="h-64 w-full rounded-card" />}
      </div>
        </>
      )}

      <AddStaffModal
        key={adding ? "adding" : "closed"}
        open={adding}
        actor={user}
        onClose={() => setAdding(false)}
        onAdded={(member) => {
          setStaff((list) => [...(list ?? []), member]);
          setAdding(false);
          setNotice({ tone: "success", text: `${member.name} was added as a Content Checker. Share the temporary password with them privately. Checkers can't change their own password or email: they ask you from Settings.` });
        }}
      />
      <ManageStaffModal key={managingId ?? "none"} member={managing} actor={user} onClose={() => setManagingId(null)} onSaved={saved} />
    </div>
  );
}

function AddStaffModal({ open, actor, onClose, onAdded }) {
  // Remounted (key) each time it opens, so the form starts empty.
  const [form, setForm] = useState(BLANK);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (event) => {
    event?.preventDefault();
    const found = {};
    if (form.name.trim().length < 2) found.name = "Enter the full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) found.email = "Enter a valid email address.";
    const issues = passwordIssues(form.password);
    if (issues.length) found.password = `Password needs ${issues.join(", ")}.`;
    const salaryMinor = toMinor(form.salary);
    if (salaryMinor === undefined) found.salary = "Enter an amount in US dollars, such as 1200 or 1200.50.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      onAdded(await api.staff.create(actor, { name: form.name.trim(), email: form.email.trim(), password: form.password, salaryMinor }));
    } catch (e) {
      setErrors(e.details && Object.keys(e.details).length ? e.details : { form: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a Content Checker"
      description="The account is ready to use at once. Give the person the temporary password privately."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={submit}>
            Add Content Checker
          </Button>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        <TextField label="Full name" required value={form.name} onChange={set("name")} error={errors.name} maxLength={100} />
        <TextField label="Email" type="email" required value={form.email} onChange={set("email")} error={errors.email} autoComplete="off" />
        <TextField label="Temporary password" type="password" required value={form.password} onChange={set("password")} error={errors.password} autoComplete="new-password" hint="At least 8 characters, including a letter and a number." />
        <TextField label="Monthly salary (USD, optional)" inputMode="decimal" value={form.salary} onChange={set("salary")} error={errors.salary ?? errors.salaryMinor} placeholder="1200.00" />
      </form>
    </Modal>
  );
}

function ManageStaffModal({ member, actor, onClose, onSaved }) {
  // Remounted (key) for each person, so the form starts from their current details.
  const [form, setForm] = useState(() => ({ name: member?.name ?? "", email: member?.email ?? "", salary: salaryText(member?.salaryMinor) }));
  const [warnings, setWarnings] = useState(null);
  const [clearReason, setClearReason] = useState("");
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);
  const [log, setLog] = useState(null);
  const memberId = member?.id;

  useEffect(() => {
    if (!memberId) return undefined;
    let live = true;
    api.staff.activity(actor, memberId).then(
      (items) => live && setLog(items),
      () => live && setLog([]),
    );
    api.staff.warnings(actor, memberId).then(
      (items) => live && setWarnings(items),
      () => live && setWarnings([]),
    );
    return () => {
      live = false;
    };
  }, [memberId, actor]);

  if (!member) return <Modal open={false} onClose={onClose} title="Manage staff" />;

  const run = async (kind, action, success) => {
    setBusy(kind);
    setErrors({});
    try {
      const updated = await action();
      onSaved(updated, success(updated));
      if (kind === "password") setPassword("");
    } catch (e) {
      setErrors(e.details && Object.keys(e.details).length ? e.details : { form: e.message });
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    const salaryMinor = toMinor(form.salary);
    if (salaryMinor === undefined) return setErrors({ salary: "Enter an amount in US dollars, such as 1200 or 1200.50." });
    if (form.name.trim().length < 2) return setErrors({ name: "Enter the full name." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setErrors({ email: "Enter a valid email address." });
    run("save", () => api.staff.update(actor, member.id, { name: form.name.trim(), email: form.email.trim(), salaryMinor }), (m) => `${m.name}'s details were saved.`);
  };
  const setNewPassword = () => {
    const issues = passwordIssues(password);
    if (issues.length) return setErrors({ password: `Password needs ${issues.join(", ")}.` });
    run("password", () => api.staff.setPassword(actor, member.id, password), (m) => `A new password was set for ${m.name}. They were signed out everywhere.`);
  };

  return (
    <Modal open size="lg" onClose={onClose} title={member.name} description={`Content Checker · ${member.email}`}>
      <div className="flex flex-col gap-5">
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        <dl className="grid grid-cols-2 gap-3 rounded-control border border-line p-3 text-body-md sm:grid-cols-4">
          <div>
            <dt className="text-caption-md text-muted">Account ID</dt>
            <dd>
              <CopyId id={member.id} />
            </dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Status</dt>
            <dd>
              <StatusBadge member={member} />
            </dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Reviewed / assigned</dt>
            <dd className="font-semibold text-ink">{`${member.stats.reviewed} / ${member.stats.assigned}`}</dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Joined</dt>
            <dd>{member.createdAt ? formatDate(member.createdAt) : "-"}</dd>
          </div>
        </dl>

        <>
            <section aria-labelledby="staff-details" className="flex flex-col gap-3">
              <h3 id="staff-details" className="text-body-lg font-semibold text-ink">
                Details and salary
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Full name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} error={errors.name} />
                <TextField label="Sign-in email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} error={errors.email} hint="Checkers can't change it themselves. Changing it signs them out." />
                <TextField label="Monthly salary (USD)" inputMode="decimal" value={form.salary} onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))} error={errors.salary ?? errors.salaryMinor} placeholder="Not set" />
              </div>
              <p className="text-caption-md text-muted">Changing the email signs the person out; they sign in again with the new address.</p>
              <Button className="self-start" loading={busy === "save"} onClick={save}>
                Save changes
              </Button>
            </section>

            <section aria-labelledby="staff-password" className="flex flex-col gap-3 border-t border-line pt-4">
              <h3 id="staff-password" className="flex items-center gap-2 text-body-lg font-semibold text-ink">
                <KeyRound className="size-4" aria-hidden="true" /> Temporary password
              </h3>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <TextField className="flex-1" label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="They are signed out everywhere. Checkers can't change their own password; they ask you." />
                <Button variant="secondary" className="sm:mt-7" loading={busy === "password"} onClick={setNewPassword}>
                  Set password
                </Button>
              </div>
            </section>

            <section aria-labelledby="staff-access" className="flex flex-col gap-3 border-t border-line pt-4">
              <h3 id="staff-access" className="text-body-lg font-semibold text-ink">
                Access
              </h3>
              {member.removedAt || member.suspendedAt ? (
                <>
                  <p className="text-body-md text-body">{member.removedAt ? `Removed from staff on ${formatDate(member.removedAt)}. They can't sign in.` : "This account is suspended and can't sign in."}</p>
                  <Button className="self-start" loading={busy === "restore"} onClick={() => run("restore", () => api.staff.restore(actor, member.id), (m) => `${m.name} is active again.`)}>
                    Restore access
                  </Button>
                </>
              ) : (
                <>
                  <TextAreaField label="Reason for removal" required rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} hint="At least 10 characters. They are told the reason and signed out at once. Content they were reviewing goes back to Content approvals." />
                  <Button
                    variant="danger"
                    className="self-start"
                    loading={busy === "remove"}
                    onClick={() => (reason.trim().length < 10 ? setErrors({ reason: "Give a reason of at least 10 characters." }) : run("remove", () => api.staff.remove(actor, member.id, reason.trim()), (m) => `${m.name} was removed from staff.`))}
                  >
                    Remove from staff
                  </Button>
                </>
              )}
            </section>
        </>

        <section aria-labelledby="staff-warnings" className="flex flex-col gap-3 border-t border-line pt-4">
            <h3 id="staff-warnings" className="flex flex-wrap items-center gap-2 text-body-lg font-semibold text-ink">
              <AlertTriangle className="size-4" aria-hidden="true" /> Warnings ({member.stats.warnings ?? 0} of {WARNING_LIMIT})
              <Badge tone={stageById(member.stats.warningStage ?? "none").tone}>{stageById(member.stats.warningStage ?? "none").label}</Badge>
            </h3>
            <p className="text-caption-md text-muted">Each warning is one point: 1 Warning, 2 Critical, 3 Serious, 4 suspended. Removing one lowers the level; below 4 a warning suspension is lifted.</p>
            {(member.stats.warnings ?? 0) > 0 && (
              <TextAreaField label="Reason for removing warnings" rows={2} maxLength={300} value={clearReason} onChange={(e) => setClearReason(e.target.value)} error={errors.clear} hint="Needed for each removal. The Checker reads it." />
            )}
            {warnings === null ? (
              <Skeleton className="h-16 w-full" />
            ) : warnings.length === 0 ? (
              <p className="text-body-md text-muted">No warnings.</p>
            ) : (
              <ol className="divide-y divide-line rounded-control border border-line">
                {warnings.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2 text-body-md">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-ink">
                        <Badge tone={w.clearedAt ? "neutral" : stageById(w.level).tone}>{stageById(w.level).label}</Badge>
                        {w.reason}
                      </p>
                      <p className="text-caption-md text-muted">
                        {w.adminName || "An administrator"} · {formatDate(w.createdAt)}
                        {w.clearedAt ? ` · removed: ${w.clearReason}` : " · active"}
                      </p>
                    </div>
                    {!w.clearedAt && (
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`Remove warning: ${w.reason}`}
                        loading={busy === `w-${w.id}`}
                        onClick={() =>
                          clearReason.trim().length < 10
                            ? setErrors({ clear: "Give a reason of at least 10 characters." })
                            : run(
                                `w-${w.id}`,
                                async () => {
                                  const next = await api.staff.removeWarning(actor, member.id, w.id, clearReason.trim());
                                  setWarnings(await api.staff.warnings(actor, member.id));
                                  return next ?? (await api.staff.list(actor)).find((m) => m.id === member.id) ?? member;
                                },
                                (m) => `A warning was removed. ${m.name} is now at: ${stageById(m.stats.warningStage ?? "none").label}.`,
                              )
                        }
                      >
                        Remove
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {(member.stats.warnings ?? 0) > 1 && (
              <Button
                variant="secondary"
                className="self-start"
                loading={busy === "clear"}
                onClick={() =>
                  clearReason.trim().length < 10
                    ? setErrors({ clear: "Give a reason of at least 10 characters." })
                    : run(
                        "clear",
                        async () => {
                          await api.staff.clearWarnings(actor, member.id, clearReason.trim());
                          setWarnings(await api.staff.warnings(actor, member.id));
                          setClearReason("");
                          return (await api.staff.list(actor)).find((m) => m.id === member.id) ?? member;
                        },
                        (m) => `${m.name}'s warnings were all removed.`,
                      )
                }
              >
                Remove all warnings
              </Button>
            )}
          </section>

        <section aria-labelledby="staff-activity" className="border-t border-line pt-4">
          <h3 id="staff-activity" className="text-body-lg font-semibold text-ink">
            What they have been doing
          </h3>
          {log === null ? (
            <Skeleton className="mt-2 h-24 w-full" />
          ) : log.length === 0 ? (
            <p className="mt-2 text-body-md text-muted">No activity recorded yet.</p>
          ) : (
            <ol className="mt-2 max-h-60 divide-y divide-line overflow-y-auto rounded-control border border-line">
              {log.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 px-3 py-2 text-body-md">
                  <span className="text-ink">{a.text}</span>
                  <time dateTime={a.at} title={formatDate(a.at)} className="shrink-0 text-caption-md text-muted">
                    {formatTimeAgo(a.at)}
                  </time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </Modal>
  );
}
