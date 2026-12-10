"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, Eye, Upload, Users } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { usePolicy, useSubmissions, useCatalog } from "@/lib/hooks";
import { formatCount, formatDate, formatPrice, pluralize } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Alert, Badge, Card, KpiCard, PageHeader, ProgressBar, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { InDevelopment } from "@/components/ui/InDevelopment";


export function TutorDashboard() {
  useCatalog(); // re-render when the live catalogue loads or changes
  const { user, activeMode, switchMode } = useSession();
  const MONETIZATION_THRESHOLD_VIEWS = usePolicy().thresholdViews; // provisional until the supervisor approves (D18); the Admin can edit it (K12)

  // Entering the studio puts the tutor in Tutor mode (M9-FE-4).
  useEffect(() => {
    if (activeMode !== "tutor") switchMode("tutor");
  }, [activeMode, switchMode]);

  const courses = api.catalog.listByTutor(user.tutorId);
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
  const totalViews = courses.reduce((sum, c) => sum + c.views, 0);
  const totalStudents = courses.reduce((sum, c) => sum + c.enrolledCount, 0);
  const eligible = totalViews >= MONETIZATION_THRESHOLD_VIEWS;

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard icon={BookOpen} label="Published courses" value={courses.length} />
        <KpiCard icon={Users} label="Enrolled students" value={formatCount(totalStudents)} />
        <KpiCard icon={Eye} label="Total views" value={formatCount(totalViews)} />
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-headline-sm">
            Monetization eligibility <Badge tone="warning">Provisional</Badge>
          </h2>
          <span className="text-body-md text-muted">
            {formatCount(Math.min(totalViews, MONETIZATION_THRESHOLD_VIEWS))} / {formatCount(MONETIZATION_THRESHOLD_VIEWS)} qualified views
          </span>
        </div>
        <ProgressBar className="mt-3" value={(Math.min(totalViews, MONETIZATION_THRESHOLD_VIEWS) / MONETIZATION_THRESHOLD_VIEWS) * 100} label="Monetization eligibility" />
        <p className="mt-2 text-caption-md text-muted">
          {eligible ? "You meet the view threshold for course and view-based earnings." : "Keep publishing to reach the view threshold."} The threshold is the SRS example value (BR-15) and is awaiting supervisor confirmation.
        </p>
      </Card>

      <h2 className="mt-8 mb-3 text-headline-sm">Your published courses</h2>
      <DataTable
        caption="Your published courses"
        rows={courses}
        columns={[
          { key: "title", header: "Course", render: (c) => <Link href={`/courses/${c.id}`} className="font-medium text-ink hover:text-primary">{c.title}</Link> },
          { key: "status", header: "Status", render: () => <StatusPill status="Published" /> },
          { key: "lessons", header: "Lessons", render: (c) => c.lessonCount },
          { key: "students", header: "Students", render: (c) => formatCount(c.enrolledCount) },
          { key: "views", header: "Views", render: (c) => formatCount(c.views) },
          { key: "price", header: "Price", render: (c) => formatPrice(c.priceMinor) },
        ]}
      />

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
            { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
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
