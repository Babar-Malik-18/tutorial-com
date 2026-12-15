"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, BarChart3, CheckCircle2, Eye, Heart, MessageSquare, MessageSquareText, Timer, UserCheck, Users } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { formatCount } from "@/lib/format";
import { Alert, Card, EmptyState, KpiCard, PageHeader, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { RangePicker, ViewsChart } from "@/components/studio/ViewsChart";

const show = (value, suffix = "") => (value === null || value === undefined ? "—" : `${formatCount(value)}${suffix}`);

/** One published item's figures and its views per day over a chosen range (M9-FE-2). Only the Tutor's own items load. */
export function ContentAnalytics() {
  const id = useSearchParams().get("id");
  const { user } = useSession();
  const [range, setRange] = useState(30);
  const [state, setState] = useState({ status: "loading", data: null });
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    api.analytics
      .tutor(user.tutorId, { days: range, contentId: id })
      .then((data) => live && setState({ status: "ready", data }))
      .catch((error) => live && setState({ status: error.code === "NOT_FOUND" ? "missing" : "error", data: null }));
    return () => {
      live = false;
    };
  }, [id, range, user.tutorId]);

  const back = (
    <Button href="/studio" variant="ghost" size="sm">
      <ArrowLeft className="size-4" aria-hidden="true" /> Back to dashboard
    </Button>
  );
  const item = state.data?.items?.find((i) => i.id === id);
  if (!id || state.status === "missing" || (state.status === "ready" && !item)) {
    return <EmptyState icon={BarChart3} title="No analytics for this item" description="Only your own published videos and courses have analytics." action={back} />;
  }
  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-6xl">
        {back}
        <Alert tone="danger" className="mt-4">
          The analytics could not be loaded. Please try again later.
        </Alert>
      </div>
    );
  }
  if (!item) return <Skeleton className="mx-auto h-96 max-w-6xl" />;

  const course = item.type === "Course";
  return (
    <div className="mx-auto max-w-6xl">
      {back}
      <PageHeader
        title={item.title}
        description={`${item.type} · ${item.lessonCount} ${item.lessonCount === 1 ? "lesson" : "lessons"}`}
        actions={
          <Button href={course ? `/courses/${item.id}` : `/videos/${item.id}`} variant="secondary">
            View public page
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard icon={Eye} label="Views" value={show(item.views)} hint="All time" />
        <KpiCard icon={Timer} label="Average watched" value={show(item.averageWatchPercent, "%")} hint="Share of each lesson actually played" />
        {course ? <KpiCard icon={Users} label="Enrolled students" value={show(item.enrollments)} /> : <KpiCard icon={Heart} label="Likes" value={show(item.likes)} />}
        {course ? <KpiCard icon={CheckCircle2} label="Completed" value={show(item.completions)} hint={item.averageProgress === null || item.averageProgress === undefined ? "No students yet" : `Average progress ${item.averageProgress}%`} /> : <KpiCard icon={MessageSquare} label="Comments" value={show(item.comments)} />}
      </div>
      <Card className="mt-6 p-5 sm:p-6">
        {state.data.viewsByDay?.length ? (
          <>
            <RangePicker value={range} onChange={setRange} className="mb-3" />
            <ViewsChart days={state.data.viewsByDay} />
          </>
        ) : (
          <p className="text-body-md text-muted">Views per day are recorded with the real server only; the demo does not record them.</p>
        )}
      </Card>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {course && <KpiCard icon={Heart} label="Likes" value={show(item.likes)} />}
        {course && <KpiCard icon={MessageSquare} label="Comments" value={show(item.comments)} />}
        <KpiCard icon={MessageSquareText} label="AskTutor questions" value={show(item.askTutorQuestions)} hint="Questions learners asked about this content" />
        <KpiCard icon={UserCheck} label="Followers gained" value={show(item.followersGained)} hint={`Learners who followed you from this ${course ? "course" : "video"}`} />
      </div>
      <p className="mt-6 text-caption-md text-muted">
        “—” means the figure is not recorded yet. <Link href="/studio/content" className="font-medium text-primary hover:underline">Manage your content</Link>
      </p>
    </div>
  );
}
