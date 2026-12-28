"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Eye, Upload, UserCheck, Users } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { usePolicy, useSubmissions, useCatalog } from "@/lib/hooks";
import { formatCount, formatDate, pluralize } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Alert, Badge, Card, KpiCard, PageHeader, ProgressBar, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { InDevelopment } from "@/components/ui/InDevelopment";
import { RangePicker, ViewsChart } from "@/components/studio/ViewsChart";

export function TutorDashboard() {
  const { user, activeMode, switchMode } = useSession();
  const MONETIZATION_THRESHOLD_VIEWS = usePolicy().thresholdViews; // set by the Admin (K12, D18)

  // Entering the studio puts the tutor in Tutor mode (M9-FE-4).
  useEffect(() => {
    if (activeMode !== "tutor") switchMode("tutor");
  }, [activeMode, switchMode]);

  // Analytics for the Tutor's own published content, counted from stored records (M9-FE-2). Until they load, or if they fail,
  // the figures say so instead of showing zero.
  const catalogVersion = useCatalog();
  const [stats, setStats] = useState({ state: "loading", data: null });
  const [reload, setReload] = useState(0);
  const [range, setRange] = useState(30); // days of views per day: 7, 30 or 90
  useEffect(() => {
    let live = true;
    api.analytics
      .tutor(user.tutorId, { days: range })
      .then((data) => live && setStats({ state: "ready", data }))
      .catch(() => live && setStats({ state: "error", data: null }));
    return () => {
      live = false;
    };
  }, [user.tutorId, catalogVersion, reload, range]);
  // Followers (owner's request, 2026-12-15): the full list is on /studio/followers.
  const [followers, setFollowers] = useState(null);
  useEffect(() => {
    let live = true;
    api.engage.follows
      .mine(user)
      .then((data) => live && setFollowers(data))
      .catch(() => live && setFollowers(null));
    return () => {
      live = false;
    };
  }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [notice, setNotice] = useState(null);
  const removeDraft = async (draft) => {
    if (!window.confirm(`Delete the draft “${draft.title}”? This cannot be undone.`)) return;
    try {
      await api.review.deleteDraft(user.tutorId, draft.id);
      setNotice({ tone: "success", text: `Draft “${draft.title}” was deleted.` });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    }
  };
  const submissions = useSubmissions().filter((s) => s.tutorId === user.tutorId && s.status !== "Published" && s.status !== "Removed");
  const ready = stats.state === "ready";
  const totals = stats.data?.totals;
  const rows = stats.data?.items ?? [];
  const totalViews = totals?.views ?? 0;
  const eligible = ready && totalViews >= MONETIZATION_THRESHOLD_VIEWS;
  // A figure that is not loaded, or not recorded in this mode, is shown as such, never as a verified zero (M9-FE-2 error case).
  const figure = (value) => (!ready ? (stats.state === "loading" ? "…" : "Unavailable") : value === null || value === undefined ? "Not recorded" : formatCount(value));
  const cell = (value) => (value === null || value === undefined ? <span className="text-muted">—</span> : formatCount(value));

  return (
    <div className="mx-auto max-w-7xl">
      <InDevelopment feature="analytics" className="mb-4" />
      <PageHeader
        title="Tutor dashboard"
        description={`Welcome, ${user.name}. Here is how your content is performing.`}
        actions={
          <Button href="/studio/new">
            <Upload className="size-4" aria-hidden="true" /> Create content
          </Button>
        }
      />

      {stats.state === "error" && (
        <Alert tone="danger" className="mb-4">
          Your analytics could not be loaded, so no figures are shown.{" "}
          <button type="button" className="font-medium underline" onClick={() => setReload((n) => n + 1)}>
            Try again
          </button>
        </Alert>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <KpiCard icon={BookOpen} label="Published content" value={figure(totals?.published)} />
        <KpiCard icon={Users} label="Enrolled students" value={figure(totals?.enrollments)} />
        <KpiCard icon={Eye} label="Total views" value={figure(totals?.views)} hint="Counted once per student and lesson per day" />
        <KpiCard icon={CheckCircle2} label="Course completions" value={figure(totals?.completions)} />
        <KpiCard icon={UserCheck} label="Followers" value={followers ? formatCount(followers.total) : "—"} hint={followers ? <Link href="/studio/followers" className="text-primary hover:underline">+{formatCount(followers.last28Days)} in 28 days · See all</Link> : undefined} />
      </div>

      {ready && (
        <Card className="mt-6 grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_240px]">
          {stats.data.viewsByDay?.length ? (
            <div>
              <RangePicker value={range} onChange={setRange} className="mb-3" />
              <ViewsChart days={stats.data.viewsByDay} />
            </div>
          ) : (
            <p className="text-body-md text-muted">Views per day are recorded with the real server only; the demo does not record them.</p>
          )}
          <div className="border-line lg:border-l lg:pl-6">
            <p className="text-body-md font-semibold text-ink">Average watched</p>
            <p className="mt-2 text-headline-lg">{totals?.averageWatchPercent === null || totals?.averageWatchPercent === undefined ? "—" : `${totals.averageWatchPercent}%`}</p>
            <p className="mt-1 text-caption-md text-muted">
              {totals?.averageWatchPercent === undefined ? "Not recorded in the demo." : totals.averageWatchPercent === null ? "No viewer has watched your content yet." : "The share of each video that viewers actually played, skipped parts not counted."}
            </p>
          </div>
        </Card>
      )}

      <Card className="mt-6 p-5 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-headline-sm">
            Monetization eligibility {ready && <Badge tone={eligible ? "success" : "info"}>{eligible ? "Eligible" : "Not yet eligible"}</Badge>}
          </h2>
          <span className="text-body-md text-muted">
            {formatCount(Math.min(totalViews, MONETIZATION_THRESHOLD_VIEWS))} / {formatCount(MONETIZATION_THRESHOLD_VIEWS)} qualified views
          </span>
        </div>
        <ProgressBar className="mt-3" value={(Math.min(totalViews, MONETIZATION_THRESHOLD_VIEWS) / MONETIZATION_THRESHOLD_VIEWS) * 100} label="Monetization eligibility" />
        <p className="mt-2 text-caption-md text-muted">
          {!ready ? "Eligibility is shown once your analytics load." : eligible ? "You meet the view threshold for course and view-based earnings." : "Keep publishing to reach the view threshold."}
        </p>
      </Card>

      <h2 className="mt-8 mb-3 text-headline-sm">Your published content</h2>
      {ready && rows.length === 0 ? (
        <Alert tone="info">Nothing of yours is published yet. Figures appear here once an Admin publishes your content.</Alert>
      ) : (
        <DataTable
          caption="Analytics for your published content"
          rows={rows}
          columns={[
            {
              key: "title",
              header: "Title",
              render: (c) => (
                <span className="flex flex-col">
                  <Link href={`/studio/analytics?id=${c.id}`} className="font-medium text-ink hover:text-primary">
                    {c.title}
                  </Link>
                  <Link href={c.type === "Course" ? `/courses/${c.id}` : `/videos/${c.id}`} className="text-caption-md text-muted hover:text-primary">
                    View public page
                  </Link>
                </span>
              ),
            },
            { key: "type", header: "Type" },
            { key: "views", header: "Views", render: (c) => cell(c.views) },
            { key: "watched", header: "Avg. watched", render: (c) => (c.averageWatchPercent === null || c.averageWatchPercent === undefined ? <span className="text-muted">—</span> : `${c.averageWatchPercent}%`) },
            { key: "students", header: "Students", render: (c) => (c.type === "Course" ? cell(c.enrollments) : <span className="text-muted">—</span>) },
            { key: "completion", header: "Avg. progress", render: (c) => (c.type !== "Course" ? <span className="text-muted">—</span> : c.averageProgress === null ? <span className="text-muted">No students yet</span> : `${c.averageProgress}%`) },
            { key: "completions", header: "Completed", render: (c) => (c.type === "Course" ? cell(c.completions) : <span className="text-muted">—</span>) },
            { key: "likes", header: "Likes", render: (c) => cell(c.likes) },
            { key: "comments", header: "Comments", render: (c) => cell(c.comments) },
            { key: "questions", header: "AskTutor questions", render: (c) => cell(c.askTutorQuestions) },
            { key: "followersGained", header: "Followers gained", render: (c) => cell(c.followersGained) },
          ]}
        />
      )}
      {ready && rows.length > 0 && <p className="mt-2 text-caption-md text-muted">Average progress is completed lessons divided by the course&apos;s lessons, averaged over enrolled students. “—” means the figure does not apply or is not recorded.</p>}

      <h2 className="mt-8 mb-3 text-headline-sm">Submissions</h2>
      {notice && (
        <Alert tone={notice.tone} className="mb-3">
          {notice.text}
        </Alert>
      )}
      {submissions.length === 0 ? (
        <Alert tone="info">You have no submissions yet. Use “Create content” to upload a video or build a course.</Alert>
      ) : (
        <DataTable
          caption="Submissions"
          rows={submissions}
          columns={[
            { key: "title", header: "Title", render: (s) => <span className="font-medium text-ink">{s.title}</span> },
            { key: "type", header: "Type" },
            { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
            { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} preparing={s.preparing} /> },
            {
              key: "action",
              header: <span className="sr-only">Action</span>,
              render: (s) =>
                (s.status === "Draft" || s.status === "Rejected") && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="secondary" href={`/studio/new?draft=${s.id}`}>
                      {s.status === "Rejected" ? "Revise" : "Edit"}
                    </Button>
                    {s.status === "Draft" && (
                      <Button size="sm" variant="ghost" aria-label={`Delete draft ${s.title}`} onClick={() => removeDraft(s)}>
                        Delete
                      </Button>
                    )}
                  </div>
                ),
            },
            {
              // Feedback is shown only once the admin returns the content (M3-FE-7, M3-FE-8).
              key: "feedback",
              header: "Feedback",
              className: "min-w-64",
              render: (s) =>
                s.status === "Rejected" ? (
                  <div className="text-caption-md">
                    <p className="text-ink">{s.adminNote}</p>
                    {s.checkerComments && <p className="mt-1 text-muted">Checker: {s.checkerComments}</p>}
                  </div>
                ) : (
                  <span className="text-muted">-</span>
                ),
            },
          ]}
        />
      )}
      <p className="mt-2 text-caption-md text-muted">{pluralize(submissions.length, "item")} including drafts and items in review.</p>
    </div>
  );
}
