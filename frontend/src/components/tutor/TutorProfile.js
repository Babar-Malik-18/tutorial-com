"use client";

import { useState } from "react";
import { BookOpen, Eye, PlayCircle, UserCheck, UserX, Users } from "lucide-react";
import { useTutorProfile } from "@/lib/hooks";
import { formatCount } from "@/lib/format";
import { Alert, Avatar, EmptyState, Skeleton } from "@/components/ui/display";
import { Pagination, usePaged } from "@/components/ui/Table";
import { Tabs } from "@/components/ui/interactive";
import { Button } from "@/components/ui/Button";
import { CourseCard, CourseGrid } from "@/components/course/CourseCard";
import { VideoCard } from "@/components/course/VideoCard";
import { FollowButton } from "@/components/tutor/FollowButton";

function Stat({ icon: Icon, value, label }) {
  return (
    <li className="flex items-center gap-2 text-body-md text-muted">
      <Icon className="size-4" aria-hidden="true" />
      <span>
        <span className="font-semibold text-ink">{formatCount(value ?? 0)}</span> {label}
      </span>
    </li>
  );
}

/** Tutor public profile (G11): name, headline, bio and totals, then the published videos and courses in tabs. */
export function TutorProfile({ tutorId }) {
  const { profile, courses, videos, loading, error } = useTutorProfile(tutorId);
  const [chosen, setChosen] = useState(null);

  if (error) return <Alert tone="danger" title="This profile could not be loaded">{error} Check your connection, then try again.</Alert>;
  if (loading || profile === undefined) {
    return (
      <div aria-busy="true" className="space-y-6">
        <Skeleton className="h-32 w-full rounded-card" />
        <Skeleton className="aspect-video w-full max-w-sm rounded-thumb" />
      </div>
    );
  }
  if (!profile) return <EmptyState icon={UserX} title="Tutor not found" description="This tutor does not exist, or has no public profile." action={<Button href="/explore">Explore</Button>} />;

  // Open on whichever list has content, videos first.
  const tab = chosen ?? (videos.length || !courses.length ? "videos" : "courses");
  const tabs = [
    { id: "videos", label: "Videos", count: videos.length },
    { id: "courses", label: "Courses", count: courses.length },
  ];

  return (
    <div className="mx-auto max-w-[1600px]">
      <header className="flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-center">
        <Avatar name={profile.name} size="xl" />
        <div className="min-w-0">
          <h1 className="text-headline-lg">{profile.name}</h1>
          {profile.headline && <p className="mt-1 text-body-lg text-muted">{profile.headline}</p>}
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1" aria-label="Totals">
            <Stat icon={PlayCircle} value={profile.videoCount} label={profile.videoCount === 1 ? "video" : "videos"} />
            <Stat icon={BookOpen} value={profile.courseCount} label={profile.courseCount === 1 ? "course" : "courses"} />
            <Stat icon={Eye} value={profile.views} label={profile.views === 1 ? "view" : "views"} />
            <Stat icon={Users} value={profile.students} label={profile.students === 1 ? "student" : "students"} />
            {typeof profile.followers === "number" && <Stat icon={UserCheck} value={profile.followers} label={profile.followers === 1 ? "follower" : "followers"} />}
          </ul>
          <div className="mt-3">
            <FollowButton tutorId={profile.id} tutorName={profile.name} initialCount={profile.followers ?? null} showCount size="md" />
          </div>
          {profile.bio && <p className="mt-3 max-w-3xl text-body-md text-ink">{profile.bio}</p>}
        </div>
      </header>

      <Tabs tabs={tabs} value={tab} onChange={setChosen} label={`${profile.name}'s content`} className="mt-6" />
      <div role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-6">
        {tab === "videos" &&
          (videos.length ? (
            <PagedGrid items={videos} label="Video pages" render={(video) => <VideoCard key={video.id} video={video} />} />
          ) : (
            <EmptyState icon={PlayCircle} title="No videos yet" description={`${profile.name} has not published any standalone videos.`} />
          ))}
        {tab === "courses" &&
          (courses.length ? (
            <PagedGrid items={courses} label="Course pages" render={(course) => <CourseCard key={course.id} course={course} />} />
          ) : (
            <EmptyState icon={BookOpen} title="No courses yet" description={`${profile.name} has not published any courses.`} />
          ))}
      </div>
    </div>
  );
}

/** A Tutor's videos or courses, 12 per page. */
function PagedGrid({ items, label, render }) {
  const { shown, pager } = usePaged(items, 12);
  return (
    <div data-paged className="scroll-mt-24">
      <CourseGrid>{shown.map(render)}</CourseGrid>
      <Pagination {...pager} label={label} className="mt-6" />
    </div>
  );
}
