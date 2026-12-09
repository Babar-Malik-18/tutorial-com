"use client";

import Link from "next/link";
import { useSession } from "@/lib/session/SessionProvider";
import { useAllUsers } from "@/lib/hooks";
import { Alert, Badge, PageHeader } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

const ROLE_LABELS = { student: "Student", tutor: "Tutor", checker: "Content Checker", admin: "Administrator" };

/** Admin users list, read-only (K05, K06, M1-FE-4). Suspend, remove and similar actions are not defined, so none are offered. */
export function UsersList() {
  const { user } = useSession();
  const users = useAllUsers(user);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Users" description="Accounts and their roles." />
      <Alert tone="info" title="Read-only" className="mb-6">
        This list is read-only. Account actions such as suspending or removing users are not defined in the approved requirements yet. Tutor applications are reviewed on the{" "}
        <Link href="/admin#applications" className="font-medium text-primary hover:underline">
          dashboard
        </Link>
        .
      </Alert>
      <DataTable
        caption="Users"
        rows={users}
        empty="No users."
        columns={[
          { key: "name", header: "Name", render: (u) => <span className="font-medium text-ink">{u.name}</span> },
          { key: "email", header: "Email", render: (u) => u.email },
          { key: "roles", header: "Roles", render: (u) => <span className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "brand" : "neutral"}>{ROLE_LABELS[r] ?? r}</Badge>)}</span> },
          { key: "verified", header: "Email", render: (u) => (u.emailVerified === false ? <Badge tone="warning">Not verified</Badge> : <Badge tone="success">Verified</Badge>) },
        ]}
      />
    </div>
  );
}
