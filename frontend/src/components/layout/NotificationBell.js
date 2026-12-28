"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatTimeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";
import { NoticeIcon } from "@/components/notifications/notice";

const NONE = [];
const LATEST = 8;
const ALERT_MS = 8000;

/**
 * Header notifications for every role (F04, M9-FE-3): the unread count, the latest items, and a short on-screen alert when a
 * new one arrives while the page is open.
 */
export function NotificationBell() {
  const { user } = useSession();
  const pathname = usePathname();
  const items = useStoredValue(api.notifications.key(user.id), NONE);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const unread = items.filter((n) => !n.readAt).length;
  // Alerts are for what arrives from now on: anything newer than the newest item at that moment.
  const [seenUntil, setSeenUntil] = useState(() => items[0]?.createdAt ?? new Date().toISOString());
  const arrived = items.filter((n) => !n.readAt && n.createdAt > seenUntil);
  const latest = arrived[0];
  const alert = open || pathname === "/notifications" ? null : latest;

  useEffect(() => {
    if (!latest) return undefined;
    const timer = setTimeout(() => setSeenUntil(latest.createdAt), ALERT_MS);
    return () => clearTimeout(timer);
  }, [latest?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openNotice = (n) => {
    if (!n.readAt) api.notifications.markRead(user.id, n.id);
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (latest) setSeenUntil(latest.createdAt);
        }}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative rounded-full p-2 text-body hover:bg-neutral-bg focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute top-0.5 right-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-4 font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {/* Always present, so screen readers announce what appears inside it. */}
      <div role="status" className="fixed top-[calc(var(--spacing-header)+0.75rem)] right-4 z-50 w-88 max-w-[calc(100vw-2rem)]">
        {alert && (
          <div data-notice-alert className="flex items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-overlay">
            <NoticeIcon category={alert.category} />
            <div className="min-w-0 flex-1">
              <Link href={alert.href ?? "/notifications"} onClick={() => openNotice(alert)} className="line-clamp-2 text-body-md font-semibold break-words text-ink hover:text-primary">
                {alert.title}
              </Link>
              {alert.body && <p className="mt-0.5 line-clamp-2 text-caption-md break-words text-body">{alert.body}</p>}
              {arrived.length > 1 && (
                <Link href="/notifications" className="mt-1 inline-block text-caption-md font-semibold text-primary hover:underline">
                  and {arrived.length - 1} more
                </Link>
              )}
            </div>
            <button type="button" onClick={() => setSeenUntil(alert.createdAt)} aria-label="Dismiss this notification" className="-mt-1 -mr-1 shrink-0 rounded-full p-1.5 text-muted hover:bg-neutral-bg hover:text-ink">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-96 max-w-[calc(100vw-1.5rem)] rounded-card border border-line bg-surface shadow-overlay max-sm:fixed max-sm:top-header max-sm:right-3">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <p className="font-semibold text-ink">
              Notifications{unread > 0 && <span className="ms-2 text-caption-md font-medium text-muted">{unread} unread</span>}
            </p>
            {unread > 0 && (
              <button type="button" onClick={() => api.notifications.markAllRead(user.id)} className="text-caption-md font-semibold text-primary hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Bell className="mx-auto size-6 text-subtle" aria-hidden="true" />
              <p className="mt-2 text-body-md text-muted">You have no notifications.</p>
            </div>
          ) : (
            <ul className="max-h-[min(28rem,60vh)] divide-y divide-line overflow-y-auto">
              {items.slice(0, LATEST).map((n) => (
                <li key={n.id}>
                  <Link href={n.href ?? "/notifications"} onClick={() => openNotice(n)} className={cn("flex items-start gap-3 px-4 py-3 hover:bg-page", !n.readAt && "bg-primary-soft/50")}>
                    <NoticeIcon category={n.category} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("line-clamp-2 text-body-md break-words text-ink", !n.readAt && "font-semibold")}>{n.title}</span>
                      {n.body && <span className="mt-0.5 line-clamp-2 text-caption-md break-words text-body">{n.body}</span>}
                      <span className="mt-0.5 block text-caption-md text-muted">{formatTimeAgo(n.createdAt)}</span>
                    </span>
                    {!n.readAt && (
                      <span className="mt-2 size-2 shrink-0 rounded-full bg-primary">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-body-md font-semibold">
            <Link href="/notifications" onClick={() => setOpen(false)} className="text-primary hover:underline">
              View all notifications
            </Link>
            <Link href="/settings/notifications" onClick={() => setOpen(false)} className="font-medium text-muted hover:text-ink hover:underline">
              Settings
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
