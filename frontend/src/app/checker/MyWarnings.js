"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { Alert, Badge, Card } from "@/components/ui/display";

/** A Content Checker's own warnings from administrators, with the reasons (owner's decision, 2026-12-13). */
export function MyWarnings() {
  const { user } = useSession();
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api.team.myWarnings(user).then(
      (d) => live && setData(d),
      () => live && setData({ limit: 3, items: [] }),
    );
    return () => {
      live = false;
    };
  }, [user]);
  if (!data) return null;
  const active = data.items.filter((w) => !w.clearedAt);
  return (
    <Card as="section" aria-labelledby="my-warnings" className="mt-8 p-5">
      <h2 id="my-warnings" className="flex items-center gap-2 text-headline-sm">
        Warnings <Badge tone={active.length >= data.limit ? "danger" : active.length ? "warning" : "success"}>{active.length} active</Badge>
      </h2>
      {active.length >= data.limit && (
        <Alert tone="warning" className="mt-3">
          You have {active.length} active warnings. The super admin will review your work and decide.
        </Alert>
      )}
      {data.items.length === 0 ? (
        <p className="mt-2 text-body-md text-muted">You have no warnings. Keep it up.</p>
      ) : (
        <ol className="mt-3 divide-y divide-line rounded-control border border-line">
          {data.items.map((w) => (
            <li key={w.id} className="px-3 py-2 text-body-md">
              <p className="text-ink">{w.reason}</p>
              <p className="text-caption-md text-muted">
                {w.adminName || "An administrator"} · {formatDate(w.createdAt)}
                {w.clearedAt ? ` · cleared by the super admin: ${w.clearReason}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
