"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { useAllUsers } from "@/lib/hooks";
import { Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/interactive";

const ROLE_LABELS = { student: "Student", tutor: "Tutor", checker: "Content Checker", admin: "Administrator" };

/** Admin users list, read-only (K05, K06, M1-FE-4). Suspend, remove and similar actions are not defined, so none are offered. */
export function UsersList() {
  const { user } = useSession();
  const users = useAllUsers(user);
  const [selected, setSelected] = useState(null);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Users" description="Every account on the platform and its roles." />
      <p className="mb-4 text-body-md text-muted">
        Students become Tutors through{" "}
        <Link href="/admin/applications" className="font-medium text-primary hover:underline">
          Tutor applications
        </Link>
        . Administrator and Content Checker accounts are created by the platform owner on the server, so they can never be granted from a browser.
      </p>
      <DataTable
        caption="Users"
        rows={users}
        empty="No users."
        columns={[
          { key: "name", header: "Name", render: (u) => <span className="font-medium text-ink">{u.name}</span> },
          { key: "email", header: "Email", render: (u) => u.email },
          { key: "roles", header: "Roles", render: (u) => <span className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "brand" : "neutral"}>{ROLE_LABELS[r] ?? r}</Badge>)}</span> },
          { key: "verified", header: "Email", render: (u) => (u.emailVerified === false ? <Badge tone="warning">Not verified</Badge> : <Badge tone="success">Verified</Badge>) },
          { key: "view", header: <span className="sr-only">Details</span>, render: (u) => (
            <Button size="sm" variant="ghost" aria-label={`View details for ${u.name}`} onClick={() => setSelected(u)}>
              View
            </Button>
          ) },
        ]}
      />
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="User details"
        description="Read-only. No account actions are defined in the approved requirements."
        footer={<Button onClick={() => setSelected(null)}>Close</Button>}
      >
        {selected && (
          <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-body-md">
            <dt className="text-muted">Name</dt>
            <dd className="font-medium text-ink">{selected.name}</dd>
            <dt className="text-muted">Email</dt>
            <dd>{selected.email}</dd>
            <dt className="text-muted">Roles</dt>
            <dd>{selected.roles.map((r) => ROLE_LABELS[r] ?? r).join(", ")}</dd>
            <dt className="text-muted">Tutor profile</dt>
            <dd>{selected.tutorId ?? "Not a Tutor"}</dd>
            <dt className="text-muted">Email status</dt>
            <dd>{selected.emailVerified === false ? "Not verified" : "Verified"}</dd>
          </dl>
        )}
      </Modal>
    </div>
  );
}
