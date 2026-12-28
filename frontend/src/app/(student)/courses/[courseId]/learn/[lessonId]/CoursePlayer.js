"use client";

import { FollowButton } from "@/components/tutor/FollowButton";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Circle, Lock, PartyPopper, PlayCircle } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyLearning } from "@/lib/hooks";
import { computeProgress, getCourseLessons } from "@/lib/progress";
import { formatDuration, pluralize } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { WatchExperience } from "@/components/watch/WatchExperience";
import { Engagement } from "@/components/watch/Engagement";
import { MoreVideos } from "@/components/watch/UpNext";
import { PlaylistQueue } from "@/components/watch/PlaylistQueue";
import { RateCourse } from "@/components/course/Rating";
import { Alert, Card, EmptyState, ProgressBar, Skeleton } from "@/components/ui/display";
import { cn } from "@/lib/cn";

export function CoursePlayer({ course, lessonId, tutorName }) {
  const { ready, user } = useSession();
  const router = useRouter();
  const { enrollments } = useMyLearning(user?.id);
  const enrollment = user ? enrollments[course.id] : undefined;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const lessons = getCourseLessons(course);
  const index = lessons.findIndex((l) => l.id === lessonId);
  const lesson = lessons[index];
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  const completedIds = enrollment?.completedLessonIds ?? [];
  const progress = computeProgress(course, completedIds);
  const isDone = completedIds.includes(lesson.id);

  // Record the viewing for the student's own history (M4-FE-4). It never blocks playback.
  const canWatch = Boolean(user && lesson && (enrollment || lesson.isFreePreview));
  useEffect(() => {
    if (canWatch) api.engage.history.record(user.id, { courseId: course.id, lessonId: lesson.id, lessonTitle: lesson.title, courseTitle: course.title });
  }, [canWatch, user?.id, course.id, course.title, lesson?.id, lesson?.title]);

  if (!ready) return <Skeleton className="aspect-video w-full max-w-5xl rounded-card" />;

  // Paid lessons need enrollment; free-preview lessons are open to everyone (M4-FE-1).
  if (!enrollment && !lesson.isFreePreview) {
    return (
      <EmptyState
        icon={Lock}
        title="Enroll to watch this lesson"
        description={`“${lesson.title}” is part of ${course.title}. Enroll in the course to unlock every lesson and track your progress.`}
        action={<Button href={`/courses/${course.id}`}>View course</Button>}
      />
    );
  }

  const toggleComplete = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.learning.setLessonComplete(user.id, course.id, lesson.id, !isDone);
      if (!isDone && next) router.push(`/courses/${course.id}/learn/${next.id}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  // The course's lessons, under the like and share buttons and above the comments (like a playlist on a video site).
  const syllabus = (
    <Card as="section" className="mt-4 overflow-hidden" aria-label="Course content">
      <div className="border-b border-line p-4">
        <h2 className="text-headline-sm">Course content</h2>
        <p className="mt-1 font-semibold text-ink">Course progress</p>
        {enrollment ? (
          <>
            <ProgressBar value={progress.percent} className="mt-2" label="Course progress" />
            <p className="mt-1.5 text-caption-md text-muted">
              {progress.percent}% · {progress.completed} of {pluralize(progress.total, "lesson")} completed
            </p>
          </>
        ) : (
          <p className="mt-1 text-caption-md text-muted">Enroll to track your progress.</p>
        )}
      </div>
      <ol className="max-h-[28rem] overflow-y-auto">
        {course.sections.map((section, si) => (
          <li key={section.id}>
            <p className="bg-page px-4 py-2 text-caption-md font-semibold text-muted">
              Section {si + 1}: {section.title}
            </p>
            <ul>
              {section.lessons.map((l) => {
                const current = l.id === lesson.id;
                const done = completedIds.includes(l.id);
                const locked = !enrollment && !l.isFreePreview;
                const Icon = done ? CheckCircle2 : locked ? Lock : PlayCircle;
                const content = (
                  <>
                    <Icon className={cn("size-4 shrink-0", done ? "text-success-fg" : locked ? "text-subtle" : "text-primary")} aria-hidden="true" />
                    <span className="flex-1">{l.title}</span>
                    <span className={cn("text-caption-md tabular-nums", current ? "text-body" : "text-muted")}>{formatDuration(l.durationSec)}</span>
                  </>
                );
                const classes = cn("flex items-center gap-3 px-4 py-2.5 text-body-md", current ? "bg-primary-soft font-semibold text-primary" : locked ? "text-muted" : "text-body");
                return (
                  <li key={l.id}>
                    {locked ? (
                      <span className={cn(classes, "cursor-not-allowed")}>{content}</span>
                    ) : (
                      <Link href={`/courses/${course.id}/learn/${l.id}`} aria-current={current ? "page" : undefined} className={cn(classes, !current && "hover:bg-neutral-bg")}>
                        {content}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </Card>
  );

  return (
    <div className="mx-auto max-w-[1600px]">
      <Link href={`/courses/${course.id}`} className="mb-3 inline-flex items-center gap-1.5 text-body-md font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> {course.title}
      </Link>

      <WatchExperience
        key={lesson.id}
        userId={user.id}
        lesson={{ ...lesson, poster: api.uploads.thumbnailSrc(course) }}
        courseId={course.id}
        courseTitle={course.title}
        upNext={next ? { title: next.title, href: `/courses/${course.id}/learn/${next.id}` } : null}
        below={<MoreVideos current={course} />}
        info={
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-caption-md font-semibold tracking-wide text-primary uppercase">
                  Lesson {index + 1} of {lessons.length}
                </p>
                <h1 className="mt-1 text-headline-md">{lesson.title}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <p className="text-body-md text-muted">{tutorName}</p>
                  <FollowButton tutorId={course.tutorId} tutorName={tutorName} fromContentId={course.id} />
                </div>
              </div>
              {enrollment && (
                <Button variant={isDone ? "secondary" : "primary"} loading={saving} onClick={toggleComplete}>
                  {isDone ? <CheckCircle2 className="size-4 text-success-fg" aria-hidden="true" /> : <Circle className="size-4" aria-hidden="true" />}
                  {isDone ? "Completed: mark as not done" : next ? "Mark as completed and continue" : "Mark as completed"}
                </Button>
              )}
            </div>
            {error && (
              <Alert tone="danger" className="mt-3">
                {error}
              </Alert>
            )}
            {!enrollment && (
              <Alert tone="info" className="mt-4" title="You are watching a free preview">
                Enroll in the course to track your progress and unlock all {pluralize(lessons.length, "lesson")}.
              </Alert>
            )}
            {enrollment && progress.isComplete && (
              <Alert tone="success" className="mt-4" title="Course completed">
                <span className="inline-flex items-center gap-1.5">
                  <PartyPopper className="size-4" aria-hidden="true" /> You have completed every lesson in this course. Rate it below the video.
                </span>
              </Alert>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
          {prev ? (
            <Button variant="secondary" href={`/courses/${course.id}/learn/${prev.id}`}>
              <ChevronLeft className="size-4" aria-hidden="true" /> Previous
            </Button>
          ) : (
            <span />
          )}
          {next ? (
            <Button variant="secondary" href={`/courses/${course.id}/learn/${next.id}`}>
              Next <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <span />
          )}
        </div>
        {canWatch && (
          <Engagement
            user={user}
            course={course}
            lesson={lesson}
            between={
              <>
                <Suspense fallback={null}>
                  <PlaylistQueue userId={user.id} lessonId={lesson.id} />
                </Suspense>
                {enrollment && progress.isComplete && <RateCourse course={course} user={user} />}
                {syllabus}
              </>
            }
          />
        )}
      </WatchExperience>
    </div>
  );
}
