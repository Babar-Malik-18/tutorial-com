"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { api } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { useCatalog, useEnrolledCourses, useStoredValue, useSubmissions } from "@/lib/hooks";
import { useSession } from "@/lib/session/SessionProvider";
import { recommendCourses } from "@/lib/recommend";
import { Alert, EmptyState, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { CourseCard, CourseGrid } from "./CourseCard";
import { VideoCard } from "./VideoCard";
import { ContinueLearning } from "./ContinueLearning";
import { ContinueWatching } from "./ContinueWatching";

const NONE = [];

/** "Recommended for you" from what this learner watched, enrolled in and follows (M8-FE-2, M4-FE-10). */
function useRecommended(limit, videos) {
  const { user } = useSession();
  const history = useStoredValue(user ? api.engage.history.key(user.id) : null, NONE) ?? NONE;
  const followed = useStoredValue(user ? api.engage.follows.key(user.id) : null, NONE) ?? NONE;
  const rows = useEnrolledCourses(user?.id);
  const courses = api.catalog.listRecommended(500);
  return recommendCourses({ courses, videos, history, enrolledIds: rows.map((r) => r.course.id), followed, limit });
}

function Section({ title, action, children }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="text-headline-md">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const newestFirst = (a, b) => String(b.updatedAt ?? b.submittedAt ?? "").localeCompare(String(a.updatedAt ?? a.submittedAt ?? ""));

/** The newest published standalone videos: from the API, or from this browser's review workflow in the demo. */
function useLatestVideos(limit) {
  const submissions = useSubmissions();
  const served = api.catalog.listVideos?.(); // a stable snapshot array with the real API; undefined in the demo
  return useMemo(() => {
    const local = submissions.filter((s) => s.type === "Video" && s.status === "Published");
    return (served?.length ? served : local).toSorted(newestFirst).slice(0, limit);
  }, [served, submissions, limit]);
}

function LatestVideos({ videos }) {
  if (videos.length === 0) return null;
  return (
    <Section title="Latest videos" action={<Link href="/explore?sort=newest" className="text-body-md font-semibold text-primary hover:underline">View all</Link>}>
      <CourseGrid>
        {videos.map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}
      </CourseGrid>
    </Section>
  );
}

/** After a few seconds of loading, says why: the free hosting sleeps when idle and takes up to a minute to wake. */
function WakingNote() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  if (!slow) return null;
  return (
    <p role="status" className="mb-4 text-body-md text-muted">
      Starting the server… The free hosting pauses when nobody is using it, so the first visit can take up to a minute.
    </p>
  );
}

/** Home page rows (B01): continue learning, trending, recommended and the latest videos (M8-FE-2, M8-FE-3, M8-FE-7). */
export function HomeCatalog() {
  const { ready, error } = useCatalog();
  const trending = api.catalog.listTrending(4);
  const videos = useLatestVideos(8);
  const allVideos = useLatestVideos(500);
  const recommended = useRecommended(4, allVideos);
  const because = recommended.because ? api.catalog.listCategories?.().find((c) => c.id === recommended.because)?.name : null;

  if (!ready) {
    if (error) return <Alert tone="danger" className="mt-10" title="The course catalog could not be loaded">{error} It will retry automatically.</Alert>;
    return (
      <div className="mt-10" aria-busy="true">
        <WakingNote />
        <Skeleton className="h-6 w-40" />
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((n) => <Skeleton key={n} className="aspect-video rounded-thumb" />)}
        </div>
      </div>
    );
  }
  if (trending.length === 0) {
    return (
      <>
        <ContinueWatching />
        <ContinueLearning />
        <LatestVideos videos={videos} />
        <div className="mt-10">
          <EmptyState icon={BookOpen} title="No courses are published yet" description="Courses appear here once a Tutor submits them and an Administrator publishes them after review." action={<Button href="/explore" variant="secondary">Browse the catalog</Button>} />
        </div>
      </>
    );
  }

  return (
    <>
      <ContinueWatching />
      <ContinueLearning />
      <Section title="Trending now" action={<Link href="/explore?sort=relevance" className="text-body-md font-semibold text-primary hover:underline">View all</Link>}>
        <CourseGrid>
          {trending.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </CourseGrid>
      </Section>
      <Section title="Recommended for you" action={<Link href="/explore?sort=newest" className="text-body-md font-semibold text-primary hover:underline">View all</Link>}>
        {recommended.personal && <p className="-mt-2 mb-4 text-body-md text-muted">{because ? `Because you watched ${because} lessons` : "Based on what you watch and the Tutors you follow"}</p>}
        <CourseGrid>
          {recommended.items.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </CourseGrid>
      </Section>
      <LatestVideos videos={videos} />
    </>
  );
}
