import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getCourseLessons } from "@/lib/progress";
import { CoursePlayer } from "./CoursePlayer";

export function generateStaticParams() {
  return api.catalog.listCourseIds().flatMap((courseId) =>
    getCourseLessons(api.catalog.getCourse(courseId)).map((lesson) => ({ courseId, lessonId: lesson.id })),
  );
}

export async function generateMetadata({ params }) {
  const { courseId, lessonId } = await params;
  const course = api.catalog.getCourse(courseId);
  const lesson = course && getCourseLessons(course).find((l) => l.id === lessonId);
  return { title: lesson ? `${lesson.title} · ${course.title}` : "Lesson not found" };
}

/** Course player (D07): SRS M4-FE-1, M5-FE-2, M5-FE-3. */
export default async function LessonPage({ params }) {
  const { courseId, lessonId } = await params;
  const course = api.catalog.getCourse(courseId);
  if (!course || !getCourseLessons(course).some((l) => l.id === lessonId)) notFound();
  const tutor = api.catalog.getTutor(course.tutorId);
  return <CoursePlayer course={course} lessonId={lessonId} tutorName={tutor.name} />;
}
