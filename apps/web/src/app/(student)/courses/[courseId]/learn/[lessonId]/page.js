import { api } from "@/lib/api";
import { getCourseLessons } from "@/lib/progress";
import { LessonRoute } from "./LessonRoute";

/** Real-API builds know no lessons at build time, so one placeholder is prerendered; real lessons render on demand. */
export function generateStaticParams() {
  const params = api.catalog.listCourseIds().flatMap((courseId) =>
    getCourseLessons(api.catalog.getCourse(courseId)).map((lesson) => ({ courseId, lessonId: lesson.id })),
  );
  return params.length ? params : [{ courseId: "_", lessonId: "_" }];
}

export async function generateMetadata({ params }) {
  const { courseId, lessonId } = await params;
  const course = api.catalog.getCourse(courseId);
  const lesson = course && getCourseLessons(course).find((l) => l.id === lessonId);
  return { title: lesson ? `${lesson.title} · ${course.title}` : "Lesson" };
}

/** Course player (D07): SRS M4-FE-1, M5-FE-2, M5-FE-3. */
export default async function LessonPage({ params }) {
  const { courseId, lessonId } = await params;
  return <LessonRoute courseId={courseId} lessonId={lessonId} />;
}
