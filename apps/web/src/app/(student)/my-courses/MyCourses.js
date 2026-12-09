"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyLearning } from "@/lib/hooks";
import { computeProgress, getProgressState, getResumeLesson } from "@/lib/progress";
import { Tabs } from "@/components/ui/interactive";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";
import { InDevelopment } from "@/components/ui/InDevelopment";

export function MyCourses() {
  const { user } = useSession();
  const { enrollments } = useMyLearning(user.id);
  const [tab, setTab] = useState("all");

  const items = Object.values(enrollments)
    .toSorted((a, b) => b.enrolledAt.localeCompare(a.enrolledAt))
    .map((e) => {
      const course = api.catalog.getCourse(e.courseId);
      if (!course) return null;
      const progress = computeProgress(course, e.completedLessonIds);
      return { course, progress, state: getProgressState(progress), resume: getResumeLesson(course, e.completedLessonIds) };
    })
    .filter(Boolean);

  const counts = {
    all: items.length,
    "in-progress": items.filter((i) => i.state !== "completed").length,
    completed: items.filter((i) => i.state === "completed").length,
  };
  const visible = tab === "all" ? items : tab === "completed" ? items.filter((i) => i.state === "completed") : items.filter((i) => i.state !== "completed");

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Your courses" description="Pick up where you left off and track your progress." />
      <InDevelopment feature="learning" className="mb-6" />
      {items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="You haven't enrolled in any courses yet"
          description="Browse verified programming courses and enrol to start tracking your progress."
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
              <EmptyState icon={BookOpen} title={tab === "completed" ? "No completed courses yet" : "No courses in progress"} description="Courses move here automatically as you complete lessons." />
            ) : (
              <CourseGrid>
                {visible.map(({ course, progress, resume }) => (
                  <CourseCard key={course.id} course={course} progress={progress} href={`/courses/${course.id}/learn/${resume.id}`} />
                ))}
              </CourseGrid>
            )}
          </div>
        </>
      )}
    </div>
  );
}
