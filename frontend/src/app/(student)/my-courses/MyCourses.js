"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, CheckCircle2 } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { useEnrolledCourses, useEnrolledCoursesLoading } from "@/lib/hooks";
import { computeProgress, getProgressState, getResumeLesson } from "@/lib/progress";
import { Tabs } from "@/components/ui/interactive";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";
import { Button } from "@/components/ui/Button";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";
import { InDevelopment } from "@/components/ui/InDevelopment";

const TABS = ["all", "in-progress", "completed"];

/** The open tab is in the address (`?tab=completed`), so the dashboard can link to the completed courses. */
export function MyCourses() {
  const { user } = useSession();
  const router = useRouter();
  const asked = useSearchParams().get("tab");
  const tab = TABS.includes(asked) ? asked : "all";
  const setTab = (next) => router.replace(next === "all" ? "/my-courses" : `/my-courses?tab=${next}`, { scroll: false });

  const items = useEnrolledCourses(user.id).map(({ enrollment: e, course }) => {
    const progress = computeProgress(course, e.completedLessonIds);
    return { course, progress, state: getProgressState(progress), resume: getResumeLesson(course, e.completedLessonIds) };
  });

  const loading = useEnrolledCoursesLoading(user.id) && items.length === 0;

  const active = items.filter((i) => i.state !== "completed");
  const completed = items.filter((i) => i.state === "completed");
  const counts = { all: items.length, "in-progress": active.length, completed: completed.length };
  const visible = { all: [...active, ...completed], "in-progress": active, completed }[tab];
  const { shown, pager } = usePaged(visible, 12, tab);
  const sections = [
    { id: "in-progress", title: "In progress", icon: BookOpen, rows: shown.filter((i) => i.state !== "completed") },
    // Always there on "All", so a learner knows where a finished course goes.
    { id: "completed", title: "Completed courses", icon: CheckCircle2, rows: shown.filter((i) => i.state === "completed"), empty: tab === "all" && completed.length === 0 && "Finish every lesson of a course and it appears here." },
  ].filter((s) => s.rows.length > 0 || s.empty);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Your courses" description="Pick up where you left off and track your progress." />
      <InDevelopment feature="learning" className="mb-6" />
      {loading ? (
        <Skeleton className="h-64 w-full rounded-card" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="You haven't enrolled in any courses yet"
          description="Browse verified programming courses and enroll to start tracking your progress."
          action={<Button href="/explore">Explore courses</Button>}
        />
      ) : (
        <>
          <Tabs
            label="Filter courses"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "all", label: "All", count: counts.all },
              { id: "in-progress", label: "In progress", count: counts["in-progress"] },
              { id: "completed", label: "Completed", count: counts.completed },
            ]}
          />
          <div role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6">
            {visible.length === 0 ? (
              <EmptyState icon={BookOpen} title={tab === "completed" ? "No completed courses yet" : "No courses in progress"} description={tab === "completed" ? "Finish every lesson of a course and it appears here." : "You have completed every course you enrolled in."} />
            ) : (
              <div data-paged className="scroll-mt-24">
                {sections.map(({ id, title, icon: Icon, rows, empty }) => (
                  <section key={id} aria-labelledby={`courses-${id}`} className="mt-10 first:mt-0">
                    <h2 id={`courses-${id}`} className={tab === "all" ? "mb-4 flex items-center gap-2 text-headline-md" : "sr-only"}>
                      <Icon className={id === "completed" ? "size-5 text-success-fg" : "size-5 text-primary"} aria-hidden="true" />
                      {title}
                    </h2>
                    {empty ? (
                      <p className="text-body-md text-muted">{empty}</p>
                    ) : (
                      <CourseGrid>
                        {rows.map(({ course, progress, resume }) => (
                          <CourseCard key={course.id} course={course} progress={progress} href={`/courses/${course.id}/learn/${resume.id}`} />
                        ))}
                      </CourseGrid>
                    )}
                  </section>
                ))}
                <Pagination {...pager} label="Course pages" className="mt-6" />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
