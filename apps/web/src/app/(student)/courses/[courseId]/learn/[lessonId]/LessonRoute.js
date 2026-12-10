"use client";

import { BookX } from "lucide-react";
import { api } from "@/lib/api";
import { useCourse } from "@/lib/hooks";
import { getCourseLessons } from "@/lib/progress";
import { Button } from "@/components/ui/Button";
import { Alert, EmptyState, Skeleton } from "@/components/ui/display";
import { CoursePlayer } from "./CoursePlayer";

/** Resolves the course from the live catalogue, then plays the lesson (D07). */
export function LessonRoute({ courseId, lessonId }) {
  const { course, status, error } = useCourse(courseId);
  if (!course) {
    if (status === "loading") return <Skeleton className="aspect-video w-full max-w-5xl rounded-card" />;
    if (status === "error") return <Alert tone="danger" title="This course could not be loaded">{error ?? "Check your connection and reload the page."}</Alert>;
    return <EmptyState icon={BookX} title="Course not found" description="This course is not published, or it was removed." action={<Button href="/explore">Explore courses</Button>} />;
  }
  if (!getCourseLessons(course).some((l) => l.id === lessonId)) {
    return <EmptyState icon={BookX} title="Lesson not found" description="This lesson is not part of the course." action={<Button href={`/courses/${course.id}`}>Back to the course</Button>} />;
  }
  const tutor = api.catalog.getTutor(course.tutorId);
  return <CoursePlayer course={course} lessonId={lessonId} tutorName={tutor?.name ?? "Tutor"} />;
}
