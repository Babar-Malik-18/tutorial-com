"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions, useCatalog } from "@/lib/hooks";
import { formatCount, formatDate, formatPrice } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Alert, PageHeader, StatusPill } from "@/components/ui/display";
import { Modal } from "@/components/ui/interactive";
import { DataTable } from "@/components/ui/Table";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { PreviewModal } from "@/components/watch/ContentPreview";

/** Tutor content manager: own published courses and every submission, with edit and remove (M3-FE-6/8/10). Own records only. */
export function ContentManager() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const published = api.catalog.listByTutor(user.tutorId);
  const items = useSubmissions().filter((s) => s.tutorId === user.tutorId && s.status !== "Removed");
  const [previewing, setPreviewing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [opening, setOpening] = useState(null);
  const router = useRouter();

  /** Published content is edited through a revision that goes back to review; the live version stays (M3-FE-8). */
  const edit = async (s) => {
    setOpening(s.id);
    setNotice(null);
    try {
      const revision = await api.review.revise(user.tutorId, s.id);
      router.push(`/studio/new?draft=${revision.id}`);
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
      setOpening(null);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.review.remove(user, confirming.id);
      setNotice({ tone: "success", text: `“${confirming.title}” was removed.` });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setConfirming(null);
      setBusy(false);
    }
  };

  const canRemove = (s) => ["Draft", "Rejected", "Published"].includes(s.status);
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Content"
        description="Manage your courses and submissions."
        actions={
          <Button href="/studio/new">
            <Upload className="size-4" aria-hidden="true" /> Create content
          </Button>
        }
      />
      {notice && (
        <Alert tone={notice.tone} className="mb-4">
          {notice.text}
        </Alert>
      )}
      <h2 className="mb-3 text-headline-sm">Published courses</h2>
      <DataTable
        caption="Your published courses"
        rows={published}
        empty="You have no published courses yet."
        columns={[
          { key: "title", header: "Course", render: (c) => <a href={`/courses/${c.id}`} className="font-medium text-primary hover:underline">{c.title}</a> },
          { key: "students", header: "Students", render: (c) => formatCount(c.enrolledCount) },
          { key: "views", header: "Views", render: (c) => formatCount(c.views) },
          { key: "price", header: "Price", render: (c) => formatPrice(c.priceMinor) },
        ]}
      />

      <h2 className="mt-8 mb-1 text-headline-sm">Submissions</h2>
      <p className="mb-3 text-body-md text-muted">
        Drafts and returned content can be edited. Published content can be edited too: your changes are reviewed before they replace the live version. Content under review can be edited once the review finishes.
      </p>
      <DataTable
        caption="Your submissions"
        rows={items}
        empty="You have no submissions yet."
        columns={[
          {
            key: "title",
            header: "Title",
            render: (s) => <SubmissionTitle submission={s} />,
          },
          { key: "type", header: "Type" },
          { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
          { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} /> },
          {
            key: "action",
            header: <span className="sr-only">Actions</span>,
            render: (s) => (
 <div className="flex gap-1">
                <Button size="sm" variant="ghost" aria-label={`Play ${s.title}`} onClick={() => setPreviewing(s)}>
                  Play
                </Button>
                {(s.status === "Draft" || s.status === "Rejected") && (
                  <Button size="sm" variant="secondary" href={`/studio/new?draft=${s.id}`}>
                    {s.status === "Rejected" ? "Revise" : "Edit"}
                  </Button>
                )}
                {s.status === "Published" && (
                  <Button size="sm" variant="secondary" loading={opening === s.id} aria-label={`Edit ${s.title}`} onClick={() => edit(s)}>
                    Edit
                  </Button>
                )}
                {canRemove(s) && (
                  <Button size="sm" variant="ghost" aria-label={`Remove ${s.title}`} onClick={() => setConfirming(s)}>
                    Remove
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <PreviewModal submission={previewing} onClose={() => setPreviewing(null)} />
      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove this content?"
        description={confirming ? `“${confirming.title}” will no longer be available${confirming.status === "Published" ? " to students" : ""}. This cannot be undone here.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={remove}>
              Remove
            </Button>
          </>
        }
      />
    </div>
  );
}
