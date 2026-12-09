"use client";

import { ClipboardList, Hourglass, Send } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { KpiCard, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";

export function CheckerDashboard() {
  const { user } = useSession();
  const all = useSubmissions();
  const mine = all.filter((s) => s.checkerId === user.id);
  const queue = mine.filter((s) => s.status === "WithChecker");
  const sentToAdmin = mine.filter((s) => s.status === "AwaitingAdmin");

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Content Checker dashboard" description="Review content the administrator has forwarded to you, and send your recommendation back to the admin." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard icon={ClipboardList} label="Waiting for your review" value={queue.length} />
        <KpiCard icon={Send} label="Sent to admin" value={sentToAdmin.length} />
        <KpiCard icon={Hourglass} label="Total assigned to you" value={mine.length} />
      </div>

      <h2 id="queue" className="mt-8 mb-3 scroll-mt-24 text-headline-sm">
        Review queue
      </h2>
      <DataTable
        caption="Review queue"
        rows={queue}
        empty="Your queue is empty. New items appear when the administrator forwards content to you."
        columns={[
          { key: "title", header: "Title", render: (s) => <span className="font-medium text-ink">{s.title}</span> },
          { key: "type", header: "Type" },
          { key: "tutor", header: "Tutor", render: (s) => api.catalog.getTutor(s.tutorId)?.name },
          { key: "category", header: "Language", render: (s) => api.catalog.getCategory(s.categoryId)?.name },
          { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
          { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
          {
            key: "action",
            header: <span className="sr-only">Action</span>,
            render: () => (
              <Button size="sm" variant="secondary" disabled title="The review screen with criteria arrives in Phase 2 (SRS M3-FE-3, M3-FE-4)">
                Review (soon)
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
}
