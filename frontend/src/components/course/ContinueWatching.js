"use client";

import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import { useEnrolledCourses, useStoredValue } from "@/lib/hooks";
import { continueWatching } from "@/lib/recommend";
import { CourseGrid, CourseThumb } from "./CourseCard";

const NONE = [];

/** "Continue watching" (M4-FE-10, owner's request 2026-12-14): lessons and videos the learner started but did not finish. */
export function ContinueWatching() {
  const { user } = useSession();
  const history = useStoredValue(user ? api.engage.history.key(user.id) : null, NONE) ?? NONE;
  const rows = useEnrolledCourses(user?.id);
  if (!user) return null;
  const completedIds = rows.flatMap(({ enrollment }) => enrollment.completedLessonIds ?? []);
  const items = continueWatching({ history, completedIds, limit: 4 });
  if (items.length === 0) return null;

  return (
    <section className="mt-10" aria-labelledby="continue-watching">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 id="continue-watching" className="text-headline-md">
          Continue watching
        </h2>
        <Link href="/history" className="text-body-md font-semibold text-primary hover:underline">
          History
        </Link>
      </div>
      <CourseGrid>
        {items.map((h) => {
          const video = h.courseId === h.lessonId;
          const item = video ? api.catalog.getVideo?.(h.courseId) : api.catalog.getCourse(h.courseId);
          const href = video ? `/videos/${h.lessonId}` : `/courses/${h.courseId}/learn/${h.lessonId}`;
          const pct = Math.round((h.fraction ?? 0) * 100);
          return (
            <Link key={h.lessonId} href={href} className="group block rounded-card focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
              <CourseThumb course={item ?? { id: h.courseId }} className="transition-shadow group-hover:shadow-card-hover">
                <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/25">
                  <PlayCircle className="size-10 text-white opacity-0 drop-shadow transition-opacity group-hover:opacity-100" aria-hidden="true" />
                </span>
                {pct > 0 && (
                  <span className="absolute inset-x-0 bottom-0 h-1 bg-black/30" aria-hidden="true">
                    <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                  </span>
                )}
              </CourseThumb>
              <p className="mt-2 line-clamp-2 text-body-md font-semibold text-ink group-hover:text-primary">{h.lessonTitle}</p>
              {!video && <p className="truncate text-caption-md text-muted">{h.courseTitle}</p>}
              <p className="mt-1 text-caption-md text-muted">{pct > 0 ? `${pct}% watched` : "Started"}</p>
            </Link>
          );
        })}
      </CourseGrid>
    </section>
  );
}
