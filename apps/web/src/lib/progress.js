/**
 * Course progress (SRS M5-FE-2, M5-FE-3, M9-FE-5).
 * progress % = completed lessons ÷ total lessons × 100, rounded down.
 */
export function getCourseLessons(course) {
  return course.sections.flatMap((section) => section.lessons);
}

export function computeProgress(course, completedLessonIds = []) {
  const lessons = getCourseLessons(course);
  if (lessons.length === 0) return { completed: 0, total: 0, percent: 0, isComplete: false };
  const done = new Set(completedLessonIds);
  const completed = lessons.filter((lesson) => done.has(lesson.id)).length;
  const percent = Math.floor((completed / lessons.length) * 100);
  return { completed, total: lessons.length, percent, isComplete: completed === lessons.length };
}

/** The lesson to resume: the first incomplete one, or the first lesson if all are done. */
export function getResumeLesson(course, completedLessonIds = []) {
  const lessons = getCourseLessons(course);
  const done = new Set(completedLessonIds);
  return lessons.find((lesson) => !done.has(lesson.id)) ?? lessons[0];
}

/** "not-started" | "in-progress" | "completed": used by the Your Courses tabs (M5-FE-4). */
export function getProgressState(progress) {
  if (progress.isComplete) return "completed";
  if (progress.completed > 0) return "in-progress";
  return "not-started";
}

/** Where a lesson or standalone video plays. A standalone video is its own "course" (course id = video id). */
export const lessonHref = (courseId, lessonId) => (courseId === lessonId ? `/videos/${lessonId}` : `/courses/${courseId}/learn/${lessonId}`);
