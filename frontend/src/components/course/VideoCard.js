import Link from "next/link";
import { PlayCircle } from "lucide-react";
import { api } from "@/lib/api";
import { formatCount, formatDuration } from "@/lib/format";
import { Avatar } from "@/components/ui/display";
import { cn } from "@/lib/cn";
import { TutorLink } from "@/components/tutor/TutorLink";

/** A standalone video's thumbnail (or a placeholder in its category's colour), with its length in the corner. */
export function VideoThumb({ video, className }) {
  const category = api.catalog.getCategory(video.categoryId);
  const src = api.uploads.thumbnailSrc(video);
  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-thumb", category?.tint ?? "bg-primary-soft", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API (public for published content)
        <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-ink/60">
          <PlayCircle className="size-10" aria-hidden="true" />
        </div>
      )}
      {video.durationSec > 0 && <span className="absolute right-2.5 bottom-2.5 rounded-md bg-ink/80 px-1.5 py-0.5 text-caption-md font-medium text-white">{formatDuration(video.durationSec)}</span>}
    </div>
  );
}

/** Video card for the home page and Explore (B01, B03): thumbnail, title, Tutor and view count. */
export function VideoCard({ video }) {
  const tutor = video.tutor ?? api.catalog.getTutor(video.tutorId);
  const category = api.catalog.getCategory(video.categoryId);
  return (
    <article className="group relative flex flex-col gap-3">
      <VideoThumb video={video} className="transition-shadow group-hover:shadow-card-hover" />
      <div className="flex gap-3">
        <Avatar name={tutor?.name ?? video.tutorName ?? "?"} size="sm" />
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-body-lg leading-snug font-semibold text-ink">
            <Link href={`/videos/${video.id}`} className="after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline">
              {video.title}
            </Link>
          </h3>
          <p className="mt-0.5 text-body-md text-muted">
            <TutorLink tutorId={video.tutorId} name={tutor?.name ?? video.tutorName} />
          </p>
          <p className="text-caption-md text-muted">
            {formatCount(video.views ?? 0)} views{category ? ` · ${category.name}` : ""}
          </p>
        </div>
      </div>
    </article>
  );
}
