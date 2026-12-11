"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";

const NONE = [];

/** Header notification dropdown (F04): unread count and the latest items (M9-FE-3). */
export function NotificationBell() {
  const { user } = useSession();
  const items = useStoredValue(api.notifications.key(user.id), NONE);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const unread = items.filter((n) => !n.readAt).length;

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

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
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
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-card border border-line bg-surface shadow-overlay">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-semibold text-ink">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={() => api.notifications.markAllRead(user.id)} className="text-caption-md font-semibold text-primary hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-body-md text-muted">You have no notifications.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {items.slice(0, 5).map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.href ?? "/notifications"}
                    onClick={() => {
                      api.notifications.markRead(user.id, n.id);
                      setOpen(false);
                    }}
                    className={cn("block px-4 py-3 hover:bg-page", !n.readAt && "bg-primary-soft/50")}
                  >
                    <p className={cn("text-body-md text-ink", !n.readAt && "font-semibold")}>{n.title}</p>
                    <p className="text-caption-md text-muted">{formatDate(n.createdAt)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-body-md font-semibold text-primary hover:bg-page">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
