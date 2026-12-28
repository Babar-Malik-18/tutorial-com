"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useNewestNotice } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { WARNING_LIMIT, activeCount, stageById, warningStage } from "@/lib/governance";
import { Alert, Badge, Card } from "@/components/ui/display";

/** A Content Checker's own warnings, one point each: 1 Warning, 2 Critical, 3 Serious, 4 suspended (owner's decision, 2026-12-13). */
export function MyWarnings() {
  const { user } = useSession();
  const news = useNewestNotice(user.id); // a new notification may be about this list: load it again
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api.team.myWarnings(user).then(
      (d) => live && setData(d),
      () => live && setData({ limit: WARNING_LIMIT, items: [] }),
    );
    return () => {
      live = false;
    };
  }, [user, news]);
  if (!data) return null;
  const count = activeCount(data.items);
  const stage = warningStage(count);
  return (
    <Card as="section" aria-labelledby="my-warnings" className="mt-8 p-5">
      <h2 id="my-warnings" className="flex items-center gap-2 text-headline-sm">
        Warnings <Badge tone={count ? stage.tone : "success"}>{count ? stage.label : "None"}</Badge>
        <span className="text-caption-md font-normal text-muted">
          {count} of {WARNING_LIMIT}
        </span>
      </h2>
      <p className="mt-1 text-caption-md text-muted">Each warning is one point: 1 is a Warning, 2 a Critical warning, 3 a Serious warning, and the {WARNING_LIMIT}th suspends your account. The administrator can remove warnings.</p>
      {count === WARNING_LIMIT - 1 && (
        <Alert tone="danger" className="mt-3">
          You have a serious warning. One more warning suspends your account.
        </Alert>
      )}
      {data.items.length === 0 ? (
        <p className="mt-2 text-body-md text-muted">You have no warnings. Keep it up.</p>
      ) : (
        <ol className="mt-3 divide-y divide-line rounded-control border border-line">
          {data.items.map((w) => (
            <li key={w.id} className="px-3 py-2 text-body-md">
              <p className="flex flex-wrap items-center gap-2 text-ink">
                <Badge tone={w.clearedAt ? "neutral" : stageById(w.level).tone}>{stageById(w.level).label}</Badge>
                {w.reason}
              </p>
              <p className="text-caption-md text-muted">
                {w.adminName || "An administrator"} · {formatDate(w.createdAt)}
                {w.clearedAt ? ` · removed by the administrator: ${w.clearReason}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
