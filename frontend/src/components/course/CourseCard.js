import Link from "next/link";
import { CheckCircle2, Code2 } from "lucide-react";
import { api } from "@/lib/api";
import { countOf, formatDurationLong, formatPrice, pluralize } from "@/lib/format";
import { Avatar, ProgressBar } from "@/components/ui/display";
import { cn } from "@/lib/cn";
import { TutorLink } from "@/components/tutor/TutorLink";
import { CardRating } from "@/components/course/Rating";

/** The Tutor's thumbnail, or a 16:9 pastel placeholder in the category's color (the mockup style). */
export function CourseThumb({ course, className, children }) {
  const category = api.catalog.getCategory(course.categoryId);
  const src = api.uploads.thumbnailSrc(course);
  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-thumb", category?.tint ?? "bg-primary-soft", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API (public for published content)
        <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex items-center gap-2 text-headline-sm text-ink/70">
            <Code2 className="size-6" aria-hidden="true" />
            {category?.name}
          </span>
        </div>
      )}
      <span className="absolute top-2.5 left-2.5 rounded-md bg-primary px-2 py-0.5 text-caption-sm font-bold tracking-wide text-white uppercase">Full course</span>
      <span className="absolute right-2.5 bottom-2.5 rounded-md bg-ink/80 px-1.5 py-0.5 text-caption-md font-medium text-white">{formatDurationLong(course.durationSec)}</span>
      {children}
    </div>
  );
}

/** Course card used in grids and rows (B01, B03, D08). */
export function CourseCard({ course, progress, href }) {
  const tutor = api.catalog.getTutor(course.tutorId);
  return (
    <article className="group relative flex flex-col gap-3">
      <CourseThumb course={course} className="transition-shadow group-hover:shadow-card-hover">
        {progress && (
          <div className="absolute inset-x-0 bottom-0">
            <ProgressBar value={progress.percent} size="sm" className="rounded-none" label={`${course.title} progress`} />
          </div>
        )}
      </CourseThumb>
      <div className="flex gap-3">
        <Avatar name={tutor?.name ?? "?"} size="sm" />
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-body-lg leading-snug font-semibold text-ink">
            <Link href={href ?? `/courses/${course.id}`} className="after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline">
              {course.title}
            </Link>
          </h3>
          <p className="mt-0.5 text-body-md text-muted">
            <TutorLink tutorId={course.tutorId} name={tutor?.name} />
          </p>
          {progress ? (
            <p className="text-caption-md text-muted">
              {progress.isComplete ? (
                <span className="inline-flex items-center gap-1 font-semibold text-success-fg">
                  <CheckCircle2 className="size-4" aria-hidden="true" /> Completed · {pluralize(progress.total, "lesson")}
                </span>
              ) : (
                <>
                  {progress.percent}% complete · {progress.completed}/{pluralize(progress.total, "lesson")}
                </>
              )}
            </p>
          ) : (
            <p className="text-caption-md text-muted">
              {countOf(course.views, "view")}{course.enrolledCount ? ` · ${countOf(course.enrolledCount, "student")}` : ""} · {course.level} ·{" "}
              <span className={cn("font-semibold", course.priceMinor ? "text-ink" : "text-success-fg")}>{formatPrice(course.priceMinor)}</span>
            </p>
          )}
          {!progress && <CardRating course={course} />}
        </div>
      </div>
    </article>
  );
}

export function CourseGrid({ children }) {
  return <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}
