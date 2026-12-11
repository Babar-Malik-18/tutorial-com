"use client";

import Link from "next/link";
import { useSession } from "@/lib/session/SessionProvider";
import { useEnrolledCourses } from "@/lib/hooks";
import { computeProgress } from "@/lib/progress";
import { CourseCard, CourseGrid } from "./CourseCard";

/** "Continue learning" row for signed-in students (M8-FE-7, M5-FE-2). */
export function ContinueLearning() {
  const { user, hasRole } = useSession();
  const rows = useEnrolledCourses(user?.id);
  if (!user || !hasRole("student")) return null;

  const items = rows
    .map(({ enrollment: e, course }) => ({ course, progress: computeProgress(course, e.completedLessonIds) }))
    .filter((item) => !item.progress.isComplete)
    .slice(0, 4);

  if (items.length === 0) return null;

  return (
    <section className="mt-10">
      <div className="mb-4 flex items-end justify-between">
        <h2 className="text-headline-md">Continue learning</h2>
        <Link href="/my-courses" className="text-body-md font-semibold text-primary hover:underline">
          Your courses
        </Link>
      </div>
      <CourseGrid>
        {items.map(({ course, progress }) => (
          <CourseCard key={course.id} course={course} progress={progress} />
        ))}
      </CourseGrid>
    </section>
  );
}
