"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, ListVideo, PlayCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { lessonHref } from "@/lib/progress";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/display";

const NONE = [];

/** The address of a playlist item played as part of the playlist (`?list=`), so the queue stays on screen. */
export const playlistItemHref = (listId, item) => `${lessonHref(item.courseId, item.lessonId)}?list=${encodeURIComponent(listId)}`;

/**
 * The playlist being played (M4-FE-3), shown under the like and share buttons: every saved lesson in order, the current one
 * highlighted, and a link to the next. Rendered only when the page was opened from a playlist. Needs <Suspense> (search params).
 */
export function PlaylistQueue({ userId, lessonId }) {
  const listId = useSearchParams().get("list");
  useStoredValue(api.engage.playlists.key(userId), NONE); // re-render when playlists change
  if (!listId) return null;
  const list = api.engage.playlists.list(userId).find((p) => p.id === listId);
  if (!list || list.items.length === 0) return null;
  const index = list.items.findIndex((i) => i.lessonId === lessonId);
  const next = list.items[index + 1];

  return (
    <Card as="section" aria-label={`Playlist: ${list.name}`} className="mt-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="flex items-center gap-2 text-headline-sm">
            <ListVideo className="size-5 text-primary" aria-hidden="true" /> {list.name}
          </h2>
          <p className="text-caption-md text-muted">
            Playlist · {index >= 0 ? `${index + 1} of ${list.items.length}` : `${list.items.length} items`}
          </p>
        </div>
        {next && (
          <Button size="sm" variant="secondary" href={playlistItemHref(list.id, next)}>
            Next in playlist <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      <ol className="max-h-80 overflow-y-auto py-1">
        {list.items.map((item, i) => {
          const current = item.lessonId === lessonId;
          return (
            <li key={item.lessonId}>
              <Link
                href={playlistItemHref(list.id, item)}
                aria-current={current ? "page" : undefined}
                className={cn("flex items-center gap-3 px-4 py-2 text-body-md", current ? "bg-primary-soft font-semibold text-primary" : "text-body hover:bg-neutral-bg")}
              >
                <span className="w-5 text-caption-md text-muted tabular-nums">{current ? <PlayCircle className="size-4 text-primary" aria-hidden="true" /> : i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.lessonTitle}</span>
                  {item.courseTitle !== item.lessonTitle && <span className="block truncate text-caption-md font-normal text-muted">{item.courseTitle}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
