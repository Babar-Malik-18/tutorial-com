"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { useSession } from "@/lib/session/SessionProvider";
import { formatCount } from "@/lib/format";
import { FollowButton } from "@/components/tutor/FollowButton";
import { CourseCard } from "@/components/course/CourseCard";
import { VideoCard } from "@/components/course/VideoCard";
import { Button } from "@/components/ui/Button";
import { Alert, Avatar, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";

const NONE = [];
const FEED_SIZE = 60; // the newest uploads, 12 per page
const when = (item) => String(item.publishedAt ?? item.updatedAt ?? item.createdAt ?? "");

/** The Tutors a learner follows, and a feed of their newest videos and courses (newest first). */
export function Following() {
  const { user } = useSession();
  const ids = useStoredValue(api.engage.follows.key(user.id), NONE) ?? NONE;
  const [state, setState] = useState({ loading: true, tutors: [], feed: [], error: null });
  const idsKey = ids.join(",");
  const { shown: feedPage, pager } = usePaged(state.feed, 12);

  useEffect(() => {
    api.engage.follows.load(user.id);
  }, [user.id]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const found = await Promise.all(
          ids.map(async (id) => {
            const [profile, content] = await Promise.all([api.catalog.getTutorProfile(id), api.catalog.listTutorContent(id)]);
            return profile ? { profile, content } : null;
          }),
        );
        const tutors = found.filter(Boolean);
        const feed = tutors
          .flatMap(({ content }) => [...content.videos.map((v) => ({ kind: "video", item: v })), ...content.courses.map((c) => ({ kind: "course", item: c }))])
          .toSorted((a, b) => when(b.item).localeCompare(when(a.item)))
          .slice(0, FEED_SIZE);
        if (live) setState({ loading: false, tutors: tutors.map((t) => t.profile), feed, error: null });
      } catch (error) {
        if (live) setState({ loading: false, tutors: [], feed: [], error: error.message });
      }
    })();
    return () => {
      live = false;
    };
  }, [idsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader title="Following" description="Tutors you follow, and the newest videos and courses they have published." />
      {state.error && <Alert tone="danger">{state.error}</Alert>}
      {state.loading ? (
        <Skeleton className="h-64 w-full rounded-card" />
      ) : ids.length === 0 ? (
        <EmptyState icon={UserPlus} title="You don't follow any Tutors yet" description="Follow a Tutor from their profile or under a video to see their new uploads here." action={<Button href="/explore">Explore</Button>} />
      ) : (
        <>
          <section aria-labelledby="following-tutors">
            <h2 id="following-tutors" className="mb-3 text-headline-sm">
              Tutors ({state.tutors.length})
            </h2>
            <ul className="flex gap-3 overflow-x-auto pb-2">
              {state.tutors.map((t) => (
                <li key={t.id}>
                  <Card className="flex w-56 flex-col items-center gap-2 p-4 text-center">
                    <Avatar name={t.name} size="lg" />
                    <Link href={`/tutors/${t.id}`} className="font-semibold text-ink hover:text-primary">
                      {t.name}
                    </Link>
                    {typeof t.followers === "number" && (
                      <p className="text-caption-md text-muted">
                        {formatCount(t.followers)} {t.followers === 1 ? "follower" : "followers"}
                      </p>
                    )}
                    <FollowButton tutorId={t.id} tutorName={t.name} />
                  </Card>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="following-latest" className="mt-8">
            <h2 id="following-latest" className="mb-3 text-headline-sm">
              Latest uploads
            </h2>
            {state.feed.length === 0 ? (
              <Alert tone="info">The Tutors you follow have not published anything yet.</Alert>
            ) : (
              <div data-paged className="grid scroll-mt-24 grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {feedPage.map(({ kind, item }) => (kind === "video" ? <VideoCard key={`v-${item.id}`} video={item} /> : <CourseCard key={`c-${item.id}`} course={item} />))}
              </div>
            )}
            {state.feed.length > 0 && <Pagination {...pager} label="Upload pages" className="mt-6" />}
          </section>
        </>
      )}
    </div>
  );
}
