"use client";

import Link from "next/link";
import { ArrowRight, ClipboardList, Hourglass, Send } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Badge, KpiCard, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { MyWarnings } from "./MyWarnings";
import { changeHeadline } from "@/components/review/ChangeSummary";
import { CHECKER_LIMIT, queueOrder, reviewProgressOf, reviewWeight, waitingSince } from "@/lib/governance";

/** The signed-in Checker's submissions: the queue (waiting for them) and what they have reviewed. */
function useMyReviews() {
  const { user } = useSession();
  const mine = useSubmissions().filter((s) => s.checkerId === user.id);
  return {
    mine,
    // Urgent first, then what has waited longest (owner's request, 2026-12-15).
    queue: mine.filter((s) => s.status === "WithChecker").toSorted(queueOrder),
    // Edits of published content are listed apart from new content (owner's request, 2026-12-15).
    newQueue: mine.filter((s) => s.status === "WithChecker" && !s.revisionOf).toSorted(queueOrder),
    editQueue: mine.filter((s) => s.status === "WithChecker" && s.revisionOf).toSorted(queueOrder),
    sentToAdmin: mine.filter((s) => s.status === "AwaitingAdmin"),
    reviewed: mine.filter((s) => s.recommendation),
  };
}

const queueColumns = [
  {
    key: "title",
    header: "Title",
    render: (s) => (
      <span className="flex flex-wrap items-center gap-2">
        <SubmissionTitle submission={s} />
        {s.revisionOf && <Badge tone="info">Edit</Badge>}
        {s.urgent && <Badge tone="danger">Urgent</Badge>}
      </span>
    ),
  },
  {
    key: "type",
    header: "Type",
    render: (s) => {
      const progress = reviewProgressOf(s);
      return progress ? `Course · ${progress.reviewed}/${progress.total} lessons` : s.type;
    },
  },
  { key: "tutor", header: "Tutor", render: (s) => api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName },
  { key: "category", header: "Language", render: (s) => api.catalog.getCategory(s.categoryId)?.name },
  { key: "waiting", header: "Assigned", render: (s) => formatDate(waitingSince(s)) },
  { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
  {
    key: "action",
    header: <span className="sr-only">Action</span>,
    render: (s) => (
      <Button size="sm" href={`/checker/review/${s.id}`}>
        Review
      </Button>
    ),
  },
];

// The edit queue shows what changed instead of the language.
const editColumns = queueColumns.map((c) => (c.key === "category" ? { key: "changes", header: "What changed", render: (s) => <span className="text-body">{changeHeadline(s.changes)}</span> } : c));

const QUEUE_EMPTY = "Your queue is empty. New items appear when the administrator forwards content to you.";

/** Checker dashboard (J01): the summary and what needs attention next. M9-FE-4. */
export function CheckerDashboard() {
  const { mine, queue, sentToAdmin, reviewed } = useMyReviews();
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Content Checker dashboard" description="Review content the administrator has forwarded to you, and send your recommendation back to the admin." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard icon={ClipboardList} label="Your review load" value={`${Math.min(CHECKER_LIMIT, queue.reduce((n, item) => n + reviewWeight(item), 0))} / ${CHECKER_LIMIT}`} hint={`${queue.length} waiting. A video takes 1 place; a course takes one per lesson, so a course of ${CHECKER_LIMIT}+ lessons fills your queue.`} />
        <KpiCard icon={Send} label="Sent to admin" value={sentToAdmin.length} />
        <KpiCard icon={Hourglass} label="Total assigned to you" value={mine.length} />
      </div>

      <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-headline-sm">Next up</h2>
        <Button href="/checker/queue" variant="ghost" size="sm">
          Open the review queue <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <DataTable caption="Next up" rows={queue.slice(0, 3)} empty={QUEUE_EMPTY} columns={queueColumns} />
      <p className="mt-4 text-body-md text-muted">
        You have reviewed {reviewed.length} {reviewed.length === 1 ? "submission" : "submissions"}.{" "}
        <Link href="/checker/history" className="font-semibold text-primary hover:underline">
          See your reviewed history
        </Link>
      </p>
      <MyWarnings />
    </div>
  );
}

/** Review queue (J02): everything forwarded to this Checker and not yet reviewed. M3-FE-3. */
export function CheckerQueue() {
  const { newQueue, editQueue } = useMyReviews();
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Review queue" description="Content the administrator forwarded to you, urgent items first and then the longest waiting. Open an item to check it against the review criteria and send your recommendation." />
      <h2 className="mb-3 text-headline-sm">New content</h2>
      <DataTable caption="New content to review" rows={newQueue} empty={QUEUE_EMPTY} columns={queueColumns} />
      <h2 className="mt-8 mb-1 text-headline-sm">Edit reviews</h2>
      <p className="mb-3 text-body-md text-muted">Changes to content that is already published. Open one to see exactly what changed.</p>
      <DataTable caption="Edits to review" rows={editQueue} empty="No edits waiting for you." columns={editColumns} />
    </div>
  );
}

/** Reviewed history (J06): this Checker's recommendations and what happened to each item since. M3-FE-4. */
export function CheckerHistory() {
  const { reviewed } = useMyReviews();
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Reviewed history" description="Your recommendations and the administrator's decision on each item." />
      <DataTable
        caption="Reviewed by you"
        rows={reviewed}
        empty="Submissions you review appear here."
        columns={[
          { key: "title", header: "Title", render: (s) => <SubmissionTitle submission={s} /> },
          { key: "type", header: "Type" },
          {
            key: "recommendation",
            header: "Your recommendation",
            render: (s) => <Badge tone={s.recommendation === "Approve" ? "success" : "danger"}>{s.recommendation}</Badge>,
          },
          { key: "reviewedAt", header: "Reviewed", render: (s) => formatDate(s.reviewedAt) },
          { key: "status", header: "Current status", render: (s) => <StatusPill status={s.status} /> },
          {
            key: "action",
            header: <span className="sr-only">Action</span>,
            render: (s) => (
              <Button size="sm" variant="ghost" href={`/checker/review/${s.id}`}>
                View
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}
