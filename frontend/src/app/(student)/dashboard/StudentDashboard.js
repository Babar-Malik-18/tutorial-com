"use client";

import Link from "next/link";
import { BookOpen, CheckCircle2, ListChecks, TrendingUp } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useEnrolledCourses, useEnrolledCoursesLoading, useStoredValue, useCatalog } from "@/lib/hooks";
import { computeProgress, getResumeLesson } from "@/lib/progress";
import { pluralize } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, KpiCard, PageHeader, ProgressBar, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";
import { lessonHref } from "@/lib/progress";
import { InDevelopment } from "@/components/ui/InDevelopment";

export function StudentDashboard() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const recent = useStoredValue(api.engage.history.key(user.id), []).slice(0, 5);

  const rows = useEnrolledCourses(user.id).map(({ enrollment: e, course }) => ({ course, progress: computeProgress(course, e.completedLessonIds), resume: getResumeLesson(course, e.completedLessonIds) }));
  const { shown: rowPage, pager } = usePaged(rows, 6);
  const loading = useEnrolledCoursesLoading(user.id) && rows.length === 0;

  const lessonsDone = rows.reduce((sum, r) => sum + r.progress.completed, 0);
  const lessonsTotal = rows.reduce((sum, r) => sum + r.progress.total, 0);
  const completedCourses = rows.filter((r) => r.progress.isComplete).length;
  const overall = lessonsTotal ? Math.floor((lessonsDone / lessonsTotal) * 100) : 0;
  const continueRow = rows.filter((r) => !r.progress.isComplete).toSorted((a, b) => b.progress.percent - a.progress.percent)[0];

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title={`Welcome back, ${user.name.split(" ")[0]}`} description="Your learning progress at a glance." />
      <InDevelopment feature="learning" className="mb-6" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={BookOpen} label="Enrolled courses" value={loading ? "…" : rows.length} href="/my-courses" />
        <KpiCard icon={CheckCircle2} label="Completed courses" value={loading ? "…" : completedCourses} href="/my-courses?tab=completed" />
        <KpiCard icon={ListChecks} label="Lessons completed" value={loading ? "…" : lessonsDone} hint={loading ? "Loading your courses" : `of ${pluralize(lessonsTotal, "lesson")} enrolled`} />
        <KpiCard icon={TrendingUp} label="Overall completion" value={loading ? "…" : `${overall}%`} />
      </div>

      {loading ? (
        <Skeleton className="mt-6 h-64 w-full rounded-card" />
      ) : rows.length === 0 ? (
        <EmptyState className="mt-6" icon={BookOpen} title="Start your first course" description="Enroll in a course to see your progress and completion statistics here." action={<Button href="/explore">Explore courses</Button>} />
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-headline-sm">Course completion</h2>
            <ul data-paged className="flex scroll-mt-24 flex-col gap-5">
              {rowPage.map(({ course, progress }) => (
                <li key={course.id}>
                  <div className="mb-1.5 flex justify-between gap-4 text-body-md">
                    <Link href={`/courses/${course.id}`} className="truncate font-medium text-ink hover:text-primary">
                      {course.title}
                    </Link>
                    <span className="shrink-0 text-muted">
                      {progress.completed}/{progress.total} · {progress.percent}%
                    </span>
                  </div>
                  <ProgressBar value={progress.percent} label={`${course.title} completion`} />
                </li>
              ))}
            </ul>
            <Pagination {...pager} label="Course pages" className="mt-4" />
          </Card>
          <Card className="self-start p-5 sm:p-6">
            <h2 className="text-headline-sm">Continue learning</h2>
            {continueRow ? (
              <>
                <p className="mt-3 font-semibold text-ink">{continueRow.course.title}</p>
                <p className="text-body-md text-muted">Next: {continueRow.resume.title}</p>
                <ProgressBar value={continueRow.progress.percent} className="mt-3" label="Progress" />
                <Button className="mt-4 w-full" href={`/courses/${continueRow.course.id}/learn/${continueRow.resume.id}`}>
                  Resume lesson
                </Button>
              </>
            ) : (
              <p className="mt-2 text-body-md text-muted">All your courses are complete. Explore something new!</p>
            )}
          </Card>
        </div>
      )}

      {recent.length > 0 && (
        <Card as="section" aria-label="Recently viewed" className="mt-6 p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-headline-sm">Recently viewed</h2>
            <Link href="/history" className="text-body-md font-medium text-primary hover:underline">
              Full history
            </Link>
          </div>
          <ul className="divide-y divide-line">
            {recent.map((e) => (
              <li key={e.lessonId} className="py-2">
                <Link href={lessonHref(e.courseId, e.lessonId)} className="font-medium text-ink hover:text-primary">
                  {e.lessonTitle}
                </Link>
                <span className="block text-caption-md text-muted">{e.courseTitle}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
