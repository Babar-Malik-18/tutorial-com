"use client";

import Link from "next/link";
import { useState } from "react";
import { UserCheck, UserX } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useAllUsers } from "@/lib/hooks";
import { formatCount, formatDate } from "@/lib/format";
import { Alert, Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";

const ROLE_LABELS = { student: "Student", tutor: "Tutor", checker: "Content Checker", admin: "Administrator" };
const ROLE_FILTER = [{ value: "", label: "All roles" }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_FILTER = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "unverified", label: "Email not verified" },
];

/** Sort options. "Most followers" counts learners who follow the Tutor (owner's request, 2026-12-14); "Most learners" counts enrollments. */
const SORTS = [
  { value: "", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "followers", label: "Most followers" },
  { value: "learners", label: "Most learners" },
  { value: "courses", label: "Most courses" },
  { value: "name", label: "Name A–Z" },
];
const byTime = (u) => (u.createdAt ? Date.parse(u.createdAt) : 0);
const COMPARE = {
  "": (a, b) => byTime(b) - byTime(a),
  oldest: (a, b) => byTime(a) - byTime(b),
  followers: (a, b) => (b.followers ?? -1) - (a.followers ?? -1) || a.name.localeCompare(b.name),
  learners: (a, b) => (b.learners ?? -1) - (a.learners ?? -1) || a.name.localeCompare(b.name),
  courses: (a, b) => (b.courses ?? -1) - (a.courses ?? -1) || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
};

const statusOf = (u) => (u.suspendedAt ? "suspended" : u.emailVerified === false ? "unverified" : "active");
const StatusBadge = ({ user }) => {
  const status = statusOf(user);
  if (status === "suspended") return <Badge tone="danger">Suspended</Badge>;
  if (status === "unverified") return <Badge tone="warning">Email not verified</Badge>;
  return <Badge tone="success">Active</Badge>;
};

/**
 * Admin users (K05–K07, M1-FE-4): search and filter every account; suspend one with a reason (it is signed out at once and
 * cannot sign in) or reactivate it. Administrator accounts are never suspended from here.
 */
export function UsersList() {
  const { user } = useSession();
  const users = useAllUsers(user);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const selected = users.find((u) => u.id === selectedId) ?? null;
  const shown = users.filter((u) => matchesText(query, u.name, u.email) && (!role || u.roles.includes(role)) && (!status || statusOf(u) === status)).toSorted(COMPARE[sort] ?? COMPARE[""]);

  const open = (u) => {
    setSelectedId(u.id);
    setReason("");
    setError(null);
  };
  const act = async (action) => {
    if (action === "suspend" && reason.trim().length < 5) return setError("Give a reason of at least 5 characters. The user receives it by email.");
    setBusy(true);
    setError(null);
    try {
      if (action === "suspend") await api.users.suspend(selected.id, reason.trim());
      else await api.users.reactivate(selected.id);
      setNotice(`${selected.name} was ${action === "suspend" ? "suspended and signed out everywhere" : "reactivated and can sign in again"}.`);
      setSelectedId(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const canSuspend = selected && !selected.roles.includes("admin");
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Users" description="Every account on the platform, its roles and status." />
      <p className="mb-4 text-body-md text-muted">
        Students become Tutors through{" "}
        <Link href="/admin/applications" className="font-medium text-primary hover:underline">
          Tutor applications
        </Link>
        . Administrator and Content Checker accounts are created by the platform owner on the server, so they can never be granted from a browser.
      </p>
      {notice && (
        <Alert tone="success" className="mb-4">
          {notice}
        </Alert>
      )}
      <FilterBar
        search={{ value: query, onChange: setQuery, label: "Search users", placeholder: "Name or email" }}
        filters={[
          { id: "role", label: "Role", value: role, onChange: setRole, options: ROLE_FILTER },
          { id: "status", label: "Status", value: status, onChange: setStatus, options: STATUS_FILTER },
          { id: "sort", label: "Sort by", value: sort, onChange: setSort, options: SORTS },
        ]}
        shown={shown.length}
        total={users.length}
      />
      <DataTable
        caption="Users"
        rows={shown}
        empty={users.length ? "No users match these filters." : "No users."}
        columns={[
          { key: "name", header: "Name", render: (u) => <span className="font-medium text-ink">{u.name}</span> },
          { key: "email", header: "Email", render: (u) => u.email },
          { key: "roles", header: "Roles", render: (u) => <span className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "brand" : "neutral"}>{ROLE_LABELS[r] ?? r}</Badge>)}</span> },
          { key: "followers", header: "Followers", render: (u) => (u.roles.includes("tutor") ? formatCount(u.followers ?? 0) : <span className="text-subtle">—</span>) },
          { key: "learners", header: "Learners", render: (u) => (u.roles.includes("tutor") ? <span title={`${u.courses ?? 0} published courses`}>{formatCount(u.learners ?? 0)}</span> : <span className="text-subtle">—</span>) },
          { key: "status", header: "Status", render: (u) => <StatusBadge user={u} /> },
          { key: "joined", header: "Joined", render: (u) => (u.createdAt ? formatDate(u.createdAt) : "—") },
          {
            key: "view",
            header: <span className="sr-only">Manage</span>,
            render: (u) => (
              <Button size="sm" variant="ghost" aria-label={`Manage ${u.name}`} onClick={() => open(u)}>
                Manage
              </Button>
            ),
          },
        ]}
      />
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.name ?? "Account"}
        description={selected?.email}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedId(null)}>
              Close
            </Button>
            {canSuspend &&
              (selected.suspendedAt ? (
                <Button loading={busy} onClick={() => act("reactivate")}>
                  <UserCheck className="size-4" aria-hidden="true" /> Reactivate account
                </Button>
              ) : (
                <Button variant="danger" loading={busy} onClick={() => act("suspend")}>
                  <UserX className="size-4" aria-hidden="true" /> Suspend account
                </Button>
              ))}
          </>
        }
      >
        {selected && (
          <div className="flex flex-col gap-4">
            {error && <Alert tone="danger">{error}</Alert>}
            <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-body-md">
              <dt className="text-muted">Roles</dt>
              <dd>{selected.roles.map((r) => ROLE_LABELS[r] ?? r).join(", ")}</dd>
              <dt className="text-muted">Status</dt>
              <dd>
                <StatusBadge user={selected} />
              </dd>
              {selected.suspendedAt && (
                <>
                  <dt className="text-muted">Suspended</dt>
                  <dd>
                    {formatDate(selected.suspendedAt)}: {selected.suspendReason}
                  </dd>
                </>
              )}
              <dt className="text-muted">Joined</dt>
              <dd>{selected.createdAt ? formatDate(selected.createdAt) : "—"}</dd>
            </dl>
            {!canSuspend && <p className="text-body-md text-muted">Administrator accounts can&apos;t be suspended here.</p>}
            {canSuspend && !selected.suspendedAt && (
              <TextAreaField
                label="Reason for suspension"
                hint="Required. The user receives this by email. They are signed out everywhere and can't sign in until reactivated; nothing is deleted."
                rows={3}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
