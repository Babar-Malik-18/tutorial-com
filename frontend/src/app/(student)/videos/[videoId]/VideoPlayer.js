"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { ArrowLeft, FileVideo } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useCatalog, useSubmissions } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { UpNext, relatedVideos } from "@/components/watch/UpNext";
import { TutorLink } from "@/components/tutor/TutorLink";
import { WatchExperience } from "@/components/watch/WatchExperience";
import { Engagement } from "@/components/watch/Engagement";
import { EmptyState, Skeleton } from "@/components/ui/display";

const DEFAULT_DURATION_SEC = 600; // only the demo player uses this; the real player reads the length from the video itself

/** A published standalone video. It plays as a one-lesson item whose course id is its own id. */
export function VideoPlayer({ videoId }) {
  const { ready, user } = useSession();
  const catalog = useCatalog();
  // The review workflow knows the Tutor's own and assigned content; every published video is also in the public catalogue.
  const submissions = useSubmissions();
  const served = api.catalog.listVideos?.(); // the public list with the real API; undefined in the demo
  const found = submissions.find((s) => s.id === videoId && s.type === "Video" && s.status === "Published") ?? api.catalog.getVideo(videoId);
  const tutor = found ? (found.tutor ?? api.catalog.getTutor(found.tutorId)) : null;
  const lesson = found ? { id: found.id, title: found.title, durationSec: found.durationSec || DEFAULT_DURATION_SEC, videoId: found.videoId ?? found.file?.uploadId ?? null, subtitleTracks: found.subtitleTracks ?? found.subtitles?.tracks ?? [], poster: api.uploads.thumbnailSrc(found) } : null;

  const upNext = useMemo(() => {
    if (!found) return [];
    const local = submissions.filter((s) => s.type === "Video" && s.status === "Published");
    return relatedVideos(found, served?.length ? served : local);
  }, [found, served, submissions]);

  useEffect(() => {
    if (user && lesson) api.engage.history.record(user.id, { courseId: lesson.id, lessonId: lesson.id, lessonTitle: lesson.title, courseTitle: lesson.title });
  }, [user, lesson?.id, lesson?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready || (!found && !catalog.ready && !catalog.error)) return <Skeleton className="aspect-video w-full max-w-5xl rounded-card" />;
  if (!found) {
    return <EmptyState icon={FileVideo} title="Video not found" description="This video is not published, or it was removed." action={<Button href="/explore">Explore</Button>} />;
  }
  if (!user) {
    return <EmptyState icon={FileVideo} title="Sign in to watch" description={`“${found.title}” is available to signed-in learners.`} action={<Button href={`/login?next=${encodeURIComponent(`/videos/${found.id}`)}`}>Sign in</Button>} />;
  }

  const course = { id: found.id, title: found.title };
  return (
    <div className="mx-auto max-w-[1600px]">
      <Link href="/explore" className="mb-3 inline-flex items-center gap-1.5 text-body-md font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden="true" /> Explore
      </Link>
      <WatchExperience
        key={found.id}
        userId={user.id}
        lesson={lesson}
        courseId={found.id}
        endTabs={[{ id: "up-next", label: "Up next", content: <UpNext videos={upNext} /> }]}
        info={
          <div>
            <h1 className="text-headline-md">{found.title}</h1>
            <p className="text-body-md text-muted">
              <TutorLink tutorId={found.tutorId} name={tutor?.name ?? "Tutorial.com Tutor"} />
            </p>
            {found.description && <p className="mt-3 rounded-card bg-neutral-bg p-3 text-body-md whitespace-pre-line text-body">{found.description}</p>}
          </div>
        }
      >
        <Engagement user={user} course={course} lesson={lesson} stats={found} />
      </WatchExperience>
    </div>
  );
}
