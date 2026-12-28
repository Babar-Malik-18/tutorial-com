"use client";

import Link from "next/link";
import { Suspense, useEffect } from "react";
import { ArrowLeft, FileVideo } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useCatalog, useSubmissions } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { MoreVideos, relatedVideos, usePublishedVideos } from "@/components/watch/UpNext";
import { PlaylistQueue } from "@/components/watch/PlaylistQueue";
import { TutorLink } from "@/components/tutor/TutorLink";
import { FollowButton } from "@/components/tutor/FollowButton";
import { WatchExperience } from "@/components/watch/WatchExperience";
import { Engagement } from "@/components/watch/Engagement";
import { EmptyState, Skeleton } from "@/components/ui/display";

const DEFAULT_DURATION_SEC = 600; // only the demo player uses this; the real player reads the length from the video itself

/** A published standalone video. It plays as a one-lesson item whose course id is its own id. */
export function VideoPlayer({ videoId }) {
  const { ready, user } = useSession();
  const catalog = useCatalog();
  // The review workflow knows the Tutor's own and assigned content; every published video is also in the public catalog.
  const submissions = useSubmissions();
  const found = submissions.find((s) => s.id === videoId && s.type === "Video" && s.status === "Published") ?? api.catalog.getVideo(videoId);
  const tutor = found ? (found.tutor ?? api.catalog.getTutor(found.tutorId)) : null;
  // Autoplay goes on to the most related video (M4-FE-11), the first one in "More videos".
  const videos = usePublishedVideos();
  const nextVideo = found ? relatedVideos(found, videos, 1)[0] : null;
  const lesson = found ? { id: found.id, title: found.title, durationSec: found.durationSec || DEFAULT_DURATION_SEC, videoId: found.videoId ?? found.file?.uploadId ?? null, subtitleTracks: found.subtitleTracks ?? found.subtitles?.tracks ?? [], notes: found.notes ?? null, poster: api.uploads.thumbnailSrc(found), chapters: found.chapters ?? [] } : null;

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

  const course = { id: found.id, title: found.title, tutorId: found.tutorId };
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
        courseTitle={found.title}
        upNext={nextVideo ? { title: nextVideo.title, href: `/videos/${nextVideo.id}` } : null}
        below={<MoreVideos current={found} />}
        info={
          <div>
            <h1 className="text-headline-md">{found.title}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <p className="text-body-md text-muted">
                <TutorLink tutorId={found.tutorId} name={tutor?.name ?? "Tutorial.com Tutor"} />
              </p>
              <FollowButton tutorId={found.tutorId} tutorName={tutor?.name} fromContentId={found.id} />
            </div>
            {found.description && <p className="mt-3 rounded-card bg-neutral-bg p-3 text-body-md whitespace-pre-line text-body">{found.description}</p>}
          </div>
        }
      >
        <Engagement
          user={user}
          course={course}
          lesson={lesson}
          stats={found}
          between={
            <Suspense fallback={null}>
              <PlaylistQueue userId={user.id} lessonId={lesson.id} />
            </Suspense>
          }
        />
      </WatchExperience>
    </div>
  );
}
