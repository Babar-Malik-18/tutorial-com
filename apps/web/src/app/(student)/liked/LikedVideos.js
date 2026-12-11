"use client";

import Link from "next/link";
import { ThumbsUp } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { lessonHref } from "@/lib/progress";
import { DataTable } from "@/components/ui/Table";

const NONE = [];

/** The signed-in student's own liked lessons. Titles come from the viewing history, since a like is made while watching (M4-FE-2). */
export function LikedVideos() {
  const { user } = useSession();
  const liked = useStoredValue(api.engage.likes.key(user.id), NONE);
  const history = useStoredValue(api.engage.history.key(user.id), NONE);
  const rows = liked
    .map((lessonId) => history.find((h) => h.lessonId === lessonId))
    .filter(Boolean)
    .map((e) => ({ ...e, id: e.lessonId }));
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Liked videos" description="Lessons you have liked. Open one and select Like again to remove it." />
      {rows.length === 0 ? (
        <EmptyState icon={ThumbsUp} title="No liked videos yet" description="Like a lesson while watching and it will be listed here." action={<Button href="/explore">Explore courses</Button>} />
      ) : (
        <DataTable
          caption="Liked videos"
          rows={rows}
          columns={[
            { key: "lesson", header: "Lesson", render: (e) => <Link href={lessonHref(e.courseId, e.lessonId)} className="font-medium text-primary hover:underline">{e.lessonTitle}</Link> },
            { key: "course", header: "Course", render: (e) => e.courseTitle },
            { key: "at", header: "Last watched", render: (e) => formatDate(e.at) },
          ]}
        />
      )}
    </div>
  );
}
