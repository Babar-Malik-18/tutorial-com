"use client";

import Link from "next/link";
import { useState } from "react";
import { Bell } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/interactive";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";

const NONE = [];
const LABEL = { content: "Content", account: "Account", course: "Course" };
const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

export function NotificationsList() {
  const { user } = useSession();
  const items = useStoredValue(api.notifications.key(user.id), NONE);
  const [filter, setFilter] = useState("all");
  const unread = items.filter((n) => !n.readAt);
  const listed = filter === "unread" ? unread : items;
  const { shown, pager } = usePaged(listed, 15, filter);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Notifications"
        actions={
          <Button variant="secondary" size="sm" disabled={unread.length === 0} onClick={() => api.notifications.markAllRead(user.id)}>
            Mark all as read
          </Button>
        }
      />
      <Tabs label="Filter" value={filter} onChange={setFilter} tabs={[{ id: "all", label: "All", count: items.length }, { id: "unread", label: "Unread", count: unread.length }]} className="mb-4" />
      <div role="tabpanel" aria-labelledby={`tab-${filter}`}>
        {listed.length === 0 ? (
          <EmptyState icon={Bell} title={filter === "unread" ? "You're all caught up" : "No notifications yet"} description="Updates about your content, account and courses appear here. You can choose what you receive in Settings." action={<Button href="/settings/notifications" variant="secondary">Notification settings</Button>} />
        ) : (
          <>
          <ul data-paged className="flex scroll-mt-24 flex-col gap-2">
            {shown.map((n) => (
              <li key={n.id}>
                <Card className={cn("flex items-start justify-between gap-3 p-4", !n.readAt && "border-primary/40 bg-primary-soft/40")}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge>{LABEL[n.category]}</Badge>
                      <span className={cn("text-body-md text-ink", !n.readAt && "font-semibold")}>{n.title}</span>
                    </p>
                    {n.body && <p className="mt-1 text-body-md text-body">{n.body}</p>}
                    <p className="mt-1 text-caption-md text-muted">
                      {when.format(new Date(n.createdAt))}
                      {n.href && (
                        <>
                          {" · "}
                          <Link href={n.href} onClick={() => api.notifications.markRead(user.id, n.id)} className="font-semibold text-primary hover:underline">
                            Open
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  {!n.readAt && (
                    <Button size="sm" variant="ghost" aria-label={`Mark as read: ${n.title}`} onClick={() => api.notifications.markRead(user.id, n.id)}>
                      Mark as read
                    </Button>
                  )}
                </Card>
              </li>
            ))}
          </ul>
          <Pagination {...pager} label="Notification pages" className="mt-4" />
          </>
        )}
      </div>
    </div>
  );
}
