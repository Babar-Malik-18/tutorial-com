import Link from "next/link";
import { api } from "@/lib/api";
import { formatCount } from "@/lib/format";
import { VideoThumb } from "@/components/course/VideoCard";

/**
 * Related videos to watch next (M8-FE-5 applied to videos): the same programming language first, then the same Tutor,
 * then the most viewed. Nothing plays automatically (autoplay is excluded, D6).
 */
export function relatedVideos(current, videos, limit = 8) {
  const score = (v) => 2 * Number(v.categoryId === current.categoryId) + Number(v.tutorId === current.tutorId);
  return videos
    .filter((v) => v.id !== current.id)
    .toSorted((a, b) => score(b) - score(a) || (b.views ?? 0) - (a.views ?? 0))
    .slice(0, limit);
}

export function UpNext({ videos }) {
  if (!videos.length) return <p className="p-4 text-body-md text-muted">No other videos are published yet.</p>;
  return (
    <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2" aria-label="Up next">
      {videos.map((video) => {
        const tutor = video.tutor ?? api.catalog.getTutor(video.tutorId);
        return (
          <li key={video.id}>
            <Link href={`/videos/${video.id}`} className="flex gap-3 rounded-control p-2 hover:bg-neutral-bg focus-visible:bg-neutral-bg focus-visible:outline-none">
              <VideoThumb video={video} className="w-36 shrink-0 rounded-control" />
              <span className="min-w-0">
                <span className="line-clamp-2 text-body-md leading-snug font-semibold text-ink">{video.title}</span>
                <span className="mt-0.5 block truncate text-caption-md text-muted">{tutor?.name ?? video.tutorName}</span>
                <span className="block text-caption-md text-muted">{formatCount(video.views ?? 0)} views</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
