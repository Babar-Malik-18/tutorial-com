"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Trash2, UserCheck, UserX } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useAllUsers, useSubmissions } from "@/lib/hooks";
import { formatCount, formatDate } from "@/lib/format";
import { Alert, Badge, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/interactive";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { PreviewModal } from "@/components/watch/ContentPreview";

const ROLE_LABELS = { student: "Student", tutor: "Tutor", checker: "Content Checker", admin: "Administrator" };
const ROLE_FILTER = [{ value: "", label: "All roles" }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_FILTER = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "removed", label: "Removed" },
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

const statusOf = (u) => (u.accountRemovedAt ? "removed" : u.suspendedAt ? "suspended" : u.emailVerified === false ? "unverified" : "active");
const StatusBadge = ({ user }) => {
  const status = statusOf(user);
  if (status === "removed") return <Badge tone="danger">Removed</Badge>;
  if (status === "suspended") return <Badge tone="danger">Suspended</Badge>;
  if (status === "unverified") return <Badge tone="warning">Email not verified</Badge>;
  return <Badge tone="success">Active</Badge>;
};

const DONE = {
  suspend: "suspended and signed out everywhere",
  remove: "removed: the account is closed and their content is down. They can appeal from the sign-in page",
  reactivate: "reactivated and can sign in again",
  restore: "restored: the account is open again and their content is back",
  restoreSuspended: "restored with their content, but is still suspended from before the removal. Reactivate the account to let them sign in",
};

/** Everything a Tutor has made, in every status, newest first (owner's request, 2026-12-28). */
function TutorContent({ tutor }) {
  const [previewing, setPreviewing] = useState(null);
  const items = useSubmissions().filter((s) => s.tutorId === (tutor.tutorId ?? `t-${tutor.id}`));
  const published = items.filter((s) => s.status === "Published").length;
  return (
    <section aria-label={`Content by ${tutor.name}`}>
      <h3 className="text-body-lg font-semibold text-ink">Content ({items.length})</h3>
      <p className="mb-2 text-caption-md text-muted">{items.length ? `${published} published, ${items.length - published} in other stages.` : "This Tutor has not made any content yet."}</p>
      {items.length > 0 && (
        <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-control border border-line">
          {items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <div className="min-w-48 flex-1">
                <SubmissionTitle submission={s} />
              </div>
              <span className="text-caption-md text-muted">
                {s.type}
                {s.submittedAt ? ` · ${formatDate(s.submittedAt)}` : ""}
              </span>
              <StatusPill status={s.status} />
              <Button size="sm" variant="ghost" aria-label={`Play ${s.title}`} onClick={() => setPreviewing(s)}>
                Play
              </Button>
            </li>
          ))}
        </ul>
      )}
      <PreviewModal submission={previewing} onClose={() => setPreviewing(null)} />
    </section>
  );
}

/**
 * Admin users (K05–K07, M1-FE-4): search and filter every account; suspend one with a reason (it is signed out at once and
 * cannot sign in) or reactivate it. A Tutor's account shows all their content and can also be removed: the content comes
 * down with it, and an accepted appeal brings both back. Administrator accounts are never changed from here.
 */
export function UsersList() {
  const { user } = useSession();
  const users = useAllUsers(user);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("");
  const router = useRouter();
  const opened = useSearchParams().get("open"); // a link from another admin page: a user id or a Tutor's public id
  const [selectedId, setSelectedId] = useState(opened);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const selected = (selectedId && users.find((u) => u.id === selectedId || u.tutorId === selectedId)) || null;
  const shown = users.filter((u) => matchesText(query, u.name, u.email) && (!role || u.roles.includes(role)) && (!status || statusOf(u) === status)).toSorted(COMPARE[sort] ?? COMPARE[""]);

  const open = (u) => {
    setSelectedId(u.id);
    setReason("");
    setError(null);
  };
  const close = () => {
    setSelectedId(null);
    if (opened) router.replace("/admin/users", { scroll: false });
  };
  const act = async (action) => {
    if ((action === "suspend" || action === "remove") && reason.trim().length < 5) return setError("Give a reason of at least 5 characters. The user receives it by email.");
    setBusy(true);
    setError(null);
    try {
      if (action === "suspend") await api.users.suspend(selected.id, reason.trim());
      else if (action === "remove") await api.users.remove(user, selected.id, reason.trim());
      else await api.users.reactivate(selected.id, { removed: Boolean(selected.accountRemovedAt) });
      setNotice(`${selected.name} was ${DONE[selected.accountRemovedAt && action === "reactivate" ? (selected.suspendedBefore ? "restoreSuspended" : "restore") : action]}.`);
      close();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const canSuspend = selected && !selected.roles.includes("admin");
  const isTutor = Boolean(selected?.roles.includes("tutor"));
  const canRemove = canSuspend && isTutor && !selected.accountRemovedAt;
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Users" description="Every account on the platform, its roles and status." />
      <p className="mb-4 text-body-md text-muted">
        Students become Tutors through{" "}
        <Link href="/admin/applications" className="font-medium text-primary hover:underline">
          Tutor applications
        </Link>
        . You add Content Checkers on the{" "}
        <Link href="/admin/staff" className="font-medium text-primary hover:underline">
          Staff
        </Link>{" "}
        page. Administrator accounts are created on the server, so they can never be granted from a browser.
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
          { key: "name", header: "Name", render: (u) =>
              u.roles.includes("tutor") ? (
                <button type="button" onClick={() => open(u)} className="text-left font-medium text-primary hover:underline">
                  {u.name}
                </button>
              ) : (
                <span className="font-medium text-ink">{u.name}</span>
              ) },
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
        size={isTutor ? "lg" : "md"}
        onClose={close}
        title={selected?.name ?? "Account"}
        description={selected?.email}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            {canSuspend &&
              (selected.suspendedAt ? (
                <Button loading={busy} onClick={() => act("reactivate")}>
                  <UserCheck className="size-4" aria-hidden="true" /> {selected.accountRemovedAt ? "Restore account and content" : "Reactivate account"}
                </Button>
              ) : (
                <Button variant={isTutor ? "secondary" : "danger"} loading={busy} onClick={() => act("suspend")}>
                  <UserX className="size-4" aria-hidden="true" /> Suspend account
                </Button>
              ))}
            {canRemove && (
              <Button variant="danger" loading={busy} onClick={() => act("remove")}>
                <Trash2 className="size-4" aria-hidden="true" /> Remove account
              </Button>
            )}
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
                  <dt className="text-muted">{selected.accountRemovedAt ? "Removed" : "Suspended"}</dt>
                  <dd>
                    {formatDate(selected.suspendedAt)}: {selected.suspendReason}
                  </dd>
                </>
              )}
              <dt className="text-muted">Joined</dt>
              <dd>{selected.createdAt ? formatDate(selected.createdAt) : "—"}</dd>
            </dl>
            {!canSuspend && <p className="text-body-md text-muted">Administrator accounts can&apos;t be suspended here.</p>}
            {isTutor && <TutorContent tutor={selected} />}
            {canSuspend && (!selected.suspendedAt || canRemove) && (
              <TextAreaField
                label={isTutor ? "Reason" : "Reason for suspension"}
                hint={
                  isTutor
                    ? "Required, and sent to the Tutor by email. Suspend: they can't sign in, but their content stays public. Remove: the account closes and all their content comes down; they can appeal, and accepting the appeal brings everything back."
                    : "Required. The user receives this by email. They are signed out everywhere and can't sign in until reactivated; nothing is deleted."
                }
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
