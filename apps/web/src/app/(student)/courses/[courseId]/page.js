import { api } from "@/lib/api";
import { CourseDetail } from "@/components/course/CourseDetail";

/** Real-API builds know no course ids at build time, so one placeholder is prerendered; every real id renders on demand. */
export function generateStaticParams() {
  const ids = api.catalog.listCourseIds();
  return (ids.length ? ids : ["_"]).map((courseId) => ({ courseId }));
}

export async function generateMetadata({ params }) {
  const { courseId } = await params;
  const course = api.catalog.getCourse(courseId);
  return { title: course?.title ?? "Course", description: course?.subtitle };
}

/** Course detail, paid and free (D01, D02): SRS M5-FE-1, M10-FE-1, M8-FE-5. Rendered by the client so it can read the live catalogue. */
export default async function CourseDetailPage({ params }) {
  const { courseId } = await params;
  return <CourseDetail courseId={courseId} />;
}
