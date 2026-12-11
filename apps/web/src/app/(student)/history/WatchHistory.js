"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { lessonHref } from "@/lib/progress";
import { DataTable } from "@/components/ui/Table";

const NONE = [];

/** The signed-in student's own viewing history, most recent first (M4-FE-4, M8-FE-7). */
export function WatchHistory() {
  const { user } = useSession();
  const entries = useStoredValue(api.engage.history.key(user.id), NONE);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Watch history" description="Lessons you have opened, most recent first." />
      {entries.length === 0 ? (
        <EmptyState icon={History} title="No watch history yet" description="Lessons you open will appear here so you can pick up where you left off." action={<Button href="/explore">Explore courses</Button>} />
      ) : (
        <DataTable
          caption="Watch history"
          rows={entries.map((e) => ({ ...e, id: e.lessonId }))}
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
