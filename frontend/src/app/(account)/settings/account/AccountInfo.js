"use client";

import Link from "next/link";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { Badge, Card } from "@/components/ui/display";
import { ChangeEmail } from "./ChangeEmail";
import { isManagedStaff } from "@/lib/governance";

const ROLE_LABEL = { student: "Student", tutor: "Tutor", checker: "Content Checker", admin: "Administrator" };

export function AccountInfo() {
  const { user, activeMode } = useSession();
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">Account</h2>
      <dl className="mt-4 grid gap-4">
        <div>
          <dt className="text-caption-md text-muted">Email address</dt>
          <dd className="flex items-center gap-2 text-body-md text-ink">
            {user.email}
            <Badge tone={user.emailVerified === false ? "warning" : "success"}>{user.emailVerified === false ? "Not verified" : "Verified"}</Badge>
          </dd>
          <dd>
            {isManagedStaff(user) ? <p className="mt-1 text-caption-md text-muted">Content Checker emails are changed by the administrator. Use Requests to the administrator below.</p> : <ChangeEmail currentEmail={user.email} />}
          </dd>
        </div>
        <div>
          <dt className="text-caption-md text-muted">Roles</dt>
          <dd className="mt-1 flex flex-wrap gap-1">
            {user.roles.map((r) => (
              <Badge key={r} tone="info">
                {ROLE_LABEL[r]}
              </Badge>
            ))}
          </dd>
          <dd className="text-caption-md text-muted">Roles are assigned by the platform. Current mode: {ROLE_LABEL[activeMode] ?? "Student"}.</dd>
        </div>
        {!api.auth.changePassword && (
        <div>
          <dt className="text-caption-md text-muted">Password</dt>
          <dd className="text-body-md">
            <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
              Reset your password by email
            </Link>
          </dd>
        </div>
        )}
      </dl>
    </Card>
  );
}
