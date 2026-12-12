"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Infinity as InfinityIcon, MessageSquareText, PlayCircle, Subtitles } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useMyLearning } from "@/lib/hooks";
import { computeProgress, getResumeLesson } from "@/lib/progress";
import { formatDurationLong, formatPrice, pluralize } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Alert, Card, ProgressBar, Skeleton } from "@/components/ui/display";
import { Curriculum } from "./Curriculum";

/** Purchase/enroll card (D01, D02, D03), plus the curriculum, which depends on enrollment state. */
export function CourseEnrollment({ course, children }) {
  const { ready, user, hasRole } = useSession();
  const learningState = useMyLearning(user?.id);
  const enrollment = user ? learningState.enrollments[course.id] : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        {children}
        <Card className="p-5 sm:p-6">
          <h2 className="mb-4 text-headline-md">Course content</h2>
          <Curriculum course={course} enrolled={Boolean(enrollment)} completedLessonIds={enrollment?.completedLessonIds} />
        </Card>
      </div>
      <div className="order-first lg:sticky lg:top-24 lg:order-none">
        {ready ? (
          <EnrollCard course={course} user={user} canLearn={!user || hasRole("student")} enrollment={enrollment} />
        ) : (
          <Skeleton className="h-80 w-full rounded-card" />
        )}
      </div>
    </div>
  );
}

function EnrollCard({ course, user, canLearn, enrollment }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [justEnrolled, setJustEnrolled] = useState(false);
  const isFree = course.priceMinor === 0;
  const firstPreview = course.sections.flatMap((s) => s.lessons).find((l) => l.isFreePreview);

  const enrollFree = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.learning.enroll(user.id, course.id);
      setJustEnrolled(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  let action;
  if (enrollment) {
    const progress = computeProgress(course, enrollment.completedLessonIds);
    const resume = getResumeLesson(course, enrollment.completedLessonIds);
    action = (
      <div className="flex flex-col gap-3">
        {justEnrolled && <Alert tone="success" title="You're enrolled!">The course is now in Your Courses.</Alert>}
        <div>
          <div className="mb-1.5 flex justify-between text-body-md">
            <span className="font-medium text-ink">Your progress</span>
            <span className="text-muted">{progress.percent}%</span>
          </div>
          <ProgressBar value={progress.percent} label="Course progress" />
          <p className="mt-1.5 text-caption-md text-muted">
            {progress.completed} of {pluralize(progress.total, "lesson")} completed
          </p>
        </div>
        <Button size="lg" href={`/courses/${course.id}/learn/${resume.id}`}>
          <PlayCircle className="size-5" aria-hidden="true" />
          {progress.completed === 0 ? "Start course" : progress.isComplete ? "Review course" : "Continue learning"}
        </Button>
      </div>
    );
  } else if (!user) {
    action = (
      <Button size="lg" href={`/login?next=${encodeURIComponent(`/courses/${course.id}`)}`}>
        Sign in to {isFree ? "enroll" : "buy"}
      </Button>
    );
  } else if (!canLearn) {
    action = <Alert tone="info">Course enrollment is available to student accounts.</Alert>;
  } else if (isFree) {
    action = (
      <Button size="lg" loading={busy} onClick={enrollFree}>
        Enroll for free
      </Button>
    );
  } else {
    action = (
      <Button size="lg" onClick={() => router.push(`/checkout/${course.id}`)}>
        Buy now
      </Button>
    );
  }

  return (
    <Card className="p-5">
      <p className="text-display text-ink">{formatPrice(course.priceMinor)}</p>
      <p className="mb-4 text-caption-md text-muted">{isFree ? "Free course" : "One-time payment · USD"}</p>
      {error && (
        <Alert tone="danger" className="mb-3">
          {error}
        </Alert>
      )}
      <div className="flex flex-col gap-2">
        {action}
        {!enrollment && firstPreview && (
          <Button variant="secondary" href={`/courses/${course.id}/learn/${firstPreview.id}`}>
            <PlayCircle className="size-4" aria-hidden="true" />
            Watch free preview lesson
          </Button>
        )}
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <p className="mb-2 text-body-md font-semibold text-ink">This course includes</p>
        <ul className="flex flex-col gap-2 text-body-md text-body">
          <li className="flex gap-2">
            <CheckCircle2 className="size-4 shrink-0 translate-y-0.5 text-primary" aria-hidden="true" />
            {pluralize(course.lessonCount, "video lesson")} ({formatDurationLong(course.durationSec)})
          </li>
          <li className="flex gap-2">
            <MessageSquareText className="size-4 shrink-0 translate-y-0.5 text-primary" aria-hidden="true" />
            AskTutor AI help while watching
          </li>
          <li className="flex gap-2">
            <Subtitles className="size-4 shrink-0 translate-y-0.5 text-primary" aria-hidden="true" />
            Smart multilingual subtitles
          </li>
          <li className="flex gap-2">
            <InfinityIcon className="size-4 shrink-0 translate-y-0.5 text-primary" aria-hidden="true" />
            Progress tracking across lessons
          </li>
        </ul>
      </div>
    </Card>
  );
}
