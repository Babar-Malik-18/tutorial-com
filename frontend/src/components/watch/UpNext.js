"use client";

import Link from "next/link";
import { useMemo } from "react";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatCount } from "@/lib/format";
import { VideoThumb } from "@/components/course/VideoCard";

/**
 * Related videos to watch next (M8-FE-5 applied to videos): the same programming language first, then the same Tutor,
 * then the most viewed. The first one plays next when autoplay is on (M4-FE-11, owner's request 2026-12-14).
 */
export function relatedVideos(current, videos, limit = 8) {
  const score = (v) => 2 * Number(v.categoryId === current.categoryId) + Number(v.tutorId === current.tutorId);
  return videos
    .filter((v) => v.id !== current.id)
    .toSorted((a, b) => score(b) - score(a) || (b.views ?? 0) - (a.views ?? 0))
    .slice(0, limit);
}

/** Every published standalone video this visitor can see: the public list with the real API, the review workflow's in the demo. */
export function usePublishedVideos() {
  const submissions = useSubmissions();
  const served = api.catalog.listVideos?.();
  return useMemo(() => (served?.length ? served : submissions.filter((s) => s.type === "Video" && s.status === "Published")), [served, submissions]);
}

export function UpNext({ videos }) {
  if (!videos.length) return <p className="p-4 text-body-md text-muted">No other videos are published yet.</p>;
  return (
    <ul className="space-y-1" aria-label="More videos">
      {videos.map((video) => {
        const tutor = video.tutor ?? api.catalog.getTutor(video.tutorId);
        return (
          <li key={video.id}>
            <Link href={`/videos/${video.id}`} className="flex gap-3 rounded-control p-1.5 hover:bg-neutral-bg focus-visible:bg-neutral-bg focus-visible:outline-none">
              <VideoThumb video={video} className="w-40 shrink-0 rounded-control" />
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

/** "More videos" under the study panel, like a video site's suggestions column. `current` is the video or course being watched. */
export function MoreVideos({ current }) {
  const videos = usePublishedVideos();
  const related = useMemo(() => relatedVideos(current, videos, 10), [current, videos]);
  return (
    <section aria-labelledby="more-videos-title" className="mt-4">
      <h2 id="more-videos-title" className="mb-2 px-1.5 text-headline-sm">
        More videos
      </h2>
      <UpNext videos={related} />
    </section>
  );
}
