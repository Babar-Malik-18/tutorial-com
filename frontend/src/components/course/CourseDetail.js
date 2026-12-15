"use client";

import Link from "next/link";
import { FollowButton } from "@/components/tutor/FollowButton";
import { useEffect } from "react";
import { BarChart3, CalendarDays, CheckCircle2, Clock, Globe, PlayCircle, SearchX } from "lucide-react";
import { api } from "@/lib/api";
import { useCourse } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { formatCount, formatDate, formatDurationLong, pluralize } from "@/lib/format";
import { Alert, Avatar, Card, EmptyState, Skeleton } from "@/components/ui/display";
import { CourseCard } from "@/components/course/CourseCard";
import { CourseEnrollment } from "@/components/course/EnrollPanel";
import { InDevelopment } from "@/components/ui/InDevelopment";
import { TutorLink } from "@/components/tutor/TutorLink";
import { RateCourse, StarRating, useCourseRating } from "@/components/course/Rating";
import { ReportButton } from "@/components/watch/ReportDialog";
import { useSession } from "@/lib/session/SessionProvider";

/** Course detail, paid and free (D01, D02): SRS M5-FE-1, M10-FE-1, M8-FE-5. */
export function CourseDetail({ courseId }) {
  const { course, status, error } = useCourse(courseId);
  const { user } = useSession();
  const rating = useCourseRating(course);
  const enrolled = Boolean(user && course && api.learning.getMyLearning(user.id)?.enrollments?.[course.id]);
  useEffect(() => {
    if (course) document.title = `${course.title} · Tutorial.com`;
  }, [course?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!course) {
    if (status === "loading") return <Skeleton className="mx-auto h-64 max-w-7xl rounded-card" />;
    if (status === "error") {
      return <Alert tone="danger" title="This course could not be loaded">{error ?? "Check your connection and reload the page."}</Alert>;
    }
    return <EmptyState icon={SearchX} title="Course not found" description="This course is not published, or it was removed." action={<Button href="/explore">Explore courses</Button>} />;
  }
  const tutor = api.catalog.getTutor(course.tutorId) ?? { id: course.tutorId, name: "Tutor", headline: "", bio: "" };
  const category = api.catalog.getCategory(course.categoryId) ?? { id: course.categoryId, name: course.categoryId };
  const related = api.catalog.listRelated(course.id, 4);

  const meta = [
    { icon: PlayCircle, label: pluralize(course.lessonCount, "lesson") },
    course.durationSec > 0 && { icon: Clock, label: `${formatDurationLong(course.durationSec)} total` },
    course.language && { icon: Globe, label: course.language },
    { icon: BarChart3, label: course.level },
    { icon: CalendarDays, label: `Updated ${formatDate(course.updatedAt)}` },
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-7xl">
      <section className="rounded-card bg-hero-gradient px-6 py-8 text-white sm:px-8">
        <nav aria-label="Breadcrumb" className="text-caption-md text-white/75">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="hover:text-white">Home</Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <Link href={`/explore?category=${category.id}`} className="hover:text-white">{category.name}</Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page" className="font-semibold text-white">{course.title}</li>
          </ol>
        </nav>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-primary px-3 py-0.5 text-caption-md font-semibold">Full course</span>
          <span className="rounded-full bg-white/15 px-3 py-0.5 text-caption-md font-semibold">AskTutor AI enabled</span>
        </div>
        <h1 className="mt-3 max-w-3xl text-[1.6rem] leading-tight font-bold text-white sm:text-display">{course.title}</h1>
        <p className="mt-2 max-w-3xl text-body-lg text-white/85">{course.subtitle}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <StarRating rating={rating} tone="inverse" />
          <ReportButton user={user} contentId={course.id} title={course.title} label="Report course" />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Avatar name={tutor.name} className="bg-white text-navy" />
          <div>
            <p className="font-semibold">
              <TutorLink tutorId={course.tutorId} name={tutor.name} className="hover:text-white" />
            </p>
            <p className="text-caption-md text-white/75">
              {tutor.headline ? `${tutor.headline} · ` : ""}{formatCount(course.enrolledCount)} students
            </p>
          </div>
        </div>
        <ul className="mt-5 flex flex-wrap gap-2">
          {meta.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-1.5 rounded-control bg-white/10 px-3 py-1.5 text-caption-md font-medium">
              <Icon className="size-3.5" aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
      </section>

      <InDevelopment feature="catalog" className="mt-4" />

      <div className="mt-6">
        <CourseEnrollment course={course}>
          <Card className="p-5 sm:p-6">
            <h2 className="mb-4 text-headline-md">{course.outcomes?.length ? "What you will learn" : "About this course"}</h2>
            {course.outcomes?.length ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {course.outcomes.map((outcome) => (
                  <li key={outcome} className="flex gap-2 text-body-md text-body">
                    <CheckCircle2 className="size-5 shrink-0 text-success-fg" aria-hidden="true" />
                    {outcome}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-md whitespace-pre-line text-body">{course.description ?? course.subtitle}</p>
            )}
          </Card>
        </CourseEnrollment>
      </div>

      {enrolled && (
        <div className="mt-6 lg:mr-[364px]">
          <RateCourse course={course} user={user} />
        </div>
      )}

      <Card className="mt-6 p-5 sm:p-6 lg:mr-[364px]">
        <h2 className="mb-4 text-headline-md">About the tutor</h2>
        <div className="flex gap-4">
          <Avatar name={tutor.name} size="lg" />
          <div>
            <p className="text-headline-sm">
              <TutorLink tutorId={course.tutorId} name={tutor.name} />
            </p>
            {tutor.headline && <p className="text-body-md text-muted">{tutor.headline}</p>}
            <div className="mt-2">
              <FollowButton tutorId={course.tutorId} tutorName={tutor.name} fromContentId={course.id} />
            </div>
            {tutor.bio && <p className="mt-3 text-body-md text-body">{tutor.bio}</p>}
          </div>
        </div>
      </Card>

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-headline-md">Related courses</h2>
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
            {related.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
