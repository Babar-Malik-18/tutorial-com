"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus, Lock, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import { formatCount, formatDate } from "@/lib/format";
import { ViewsChart } from "@/components/studio/ViewsChart";
import { DataTable } from "@/components/ui/Table";
import { Alert, Avatar, Card, KpiCard, PageHeader, Skeleton } from "@/components/ui/display";

/**
 * Who follows the Tutor, like a channel's subscriber list: the total, new followers in the last 28 days (a bar per day)
 * and the list, newest first. Learners whose profile is private are counted but shown only as "Private learner".
 */
export function Followers() {
  const { user } = useSession();
  const [state, setState] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let live = true;
    api.engage.follows
      .mine(user)
      .then((data) => live && setState({ loading: false, data, error: null }))
      .catch((error) => live && setState({ loading: false, data: null, error: error.message }));
    return () => {
      live = false;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = state.data;
  const columns = [
    {
      key: "name",
      header: "Follower",
      render: (f) => (
        <span className="flex items-center gap-3">
          {f.private ? (
            <span className="grid size-8 place-items-center rounded-full bg-neutral-bg text-muted">
              <Lock className="size-4" aria-hidden="true" />
            </span>
          ) : (
            <Avatar name={f.name} size="sm" />
          )}
          <span className={f.private ? "text-muted" : "font-medium text-ink"}>{f.name}</span>
        </span>
      ),
    },
    { key: "at", header: "Following since", render: (f) => (f.at ? formatDate(f.at) : "—") },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Followers" description="Learners who follow you hear about your new videos and courses." />
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      {state.loading ? (
        <Skeleton className="h-96 w-full rounded-card" />
      ) : (
        data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <KpiCard icon={UserCheck} label="Followers" value={formatCount(data.total)} />
              <KpiCard icon={CalendarPlus} label="New in the last 28 days" value={formatCount(data.last28Days)} />
            </div>
            <Card className="mt-6 p-5">
              <ViewsChart days={data.byDay.map((d) => ({ day: d.day, views: d.followers }))} title="New followers per day" one="new follower" many="new followers" />
            </Card>
            {data.bySource?.length > 0 && (
              <>
                <h2 className="mt-8 mb-1 text-headline-sm">Where your followers came from</h2>
                <p className="mb-3 text-caption-md text-muted">The video or course a learner was on when they followed you. Learners who followed from your profile are counted under “Your profile”.</p>
                <DataTable
                  caption="Where your followers came from"
                  pageSize={5}
                  rows={data.bySource.map((s) => ({ ...s, id: s.contentId ?? "profile" }))}
                  columns={[
                    {
                      key: "source",
                      header: "From",
                      render: (s) =>
                        s.contentId ? (
                          <Link href={`/studio/analytics?id=${s.contentId}`} className="font-medium text-primary hover:underline">
                            {s.title}
                          </Link>
                        ) : (
                          <span className="text-muted">Your profile</span>
                        ),
                    },
                    { key: "type", header: "Type", render: (s) => s.type ?? "—" },
                    { key: "followers", header: "Followers", render: (s) => formatCount(s.followers) },
                    { key: "share", header: "Share", render: (s) => `${data.total ? Math.round((s.followers / data.total) * 100) : 0}%` },
                  ]}
                />
              </>
            )}
            <h2 className="mt-8 mb-3 text-headline-sm">Your followers</h2>
            <DataTable caption="Your followers" columns={columns} rows={data.items.map((f, i) => ({ ...f, id: f.id ?? `private-${i}` }))} empty="No one follows you yet. Share your profile to get your first followers." />
          </>
        )
      )}
    </div>
  );
}
