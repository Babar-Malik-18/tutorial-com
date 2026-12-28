"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { TextAreaField } from "@/components/ui/Field";
import { Alert, PageHeader, StatusPill } from "@/components/ui/display";
import { Modal, Tabs } from "@/components/ui/interactive";
import { DataTable } from "@/components/ui/Table";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { FilterBar, matchesText } from "@/components/ui/FilterBar";
import { PreviewModal } from "@/components/watch/ContentPreview";
import { CourseReviewsModal } from "@/components/course/Rating";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "Draft", label: "Drafts" },
  { id: "Submitted", label: "Awaiting forwarding" },
  { id: "WithChecker", label: "With checker" },
  { id: "AwaitingAdmin", label: "Decision needed" },
  { id: "Published", label: "Published" },
  { id: "Rejected", label: "Returned" },
  { id: "Removed", label: "Removed" },
];

/** Admin view of all content with removal and a recorded reason (K04, M3-FE-5, M3-FE-6). */
export function AllContent() {
  const { user } = useSession();
  const all = useSubmissions();
  const [previewing, setPreviewing] = useState(null);
  const [ratingsFor, setRatingsFor] = useState(null);
  const [tab, setTab] = useState("all");
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [deleting, setDeleting] = useState(null); // removed content the Admin is about to delete for good
  const count = (id) => (id === "all" ? all.length : all.filter((s) => s.status === id).length);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const inTab = tab === "all" ? all : all.filter((s) => s.status === tab);
  const rows = inTab.filter((s) => matchesText(query, s.title, api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName) && (!type || s.type === type));

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.review.remove(user, target.id, { reason });
      setNotice(`“${target.title}” was removed and the Tutor was notified. The action is recorded.`);
      setTarget(null);
      setReason("");
    } catch (e) {
      setError(e.details?.reason ?? e.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteForGood = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.review.deleteForever(user, deleting.id);
      setNotice(`“${deleting.title}” was deleted for good.`);
      setDeleting(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="All content" description="Every course and video submission and its status." />
      {notice && (
        <Alert tone="success" className="mb-3">
          {notice}
        </Alert>
      )}
      <Tabs label="Content status" value={tab} onChange={setTab} tabs={FILTERS.map((f) => ({ ...f, count: count(f.id) }))} className="mb-4" />
      <FilterBar search={{ value: query, onChange: setQuery, label: "Search content", placeholder: "Title or tutor" }} filters={[{ id: "type", label: "Type", value: type, onChange: setType, options: [{ value: "", label: "All types" }, { value: "Course", label: "Courses" }, { value: "Video", label: "Videos" }] }]} shown={rows.length} total={inTab.length} />
      <DataTable
        caption="All content"
        rows={rows}
        empty="Nothing in this status."
        columns={[
          { key: "title", header: "Title", render: (s) => <SubmissionTitle submission={s} /> },
          { key: "type", header: "Type" },
          { key: "tutor", header: "Tutor", render: (s) => (
              <Link href={`/admin/users?open=${encodeURIComponent(s.tutorId)}`} className="font-medium text-primary hover:underline">
                {api.catalog.getTutor(s.tutorId)?.name ?? s.tutorName}
              </Link>
            ) },
          { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
          { key: "status", header: "Status", render: (s) => (
              <>
                <StatusPill status={s.status} />
                {s.deletesAt && <span className="mt-1 block text-caption-md whitespace-nowrap text-muted">Deletes on {formatDate(s.deletesAt)}</span>}
              </>
            ) },
          {
            key: "action",
            header: <span className="sr-only">Action</span>,
            render: (s) => (
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="ghost" aria-label={`Play ${s.title}`} onClick={() => setPreviewing(s)}>
                  Play
                </Button>
                {s.type === "Course" && s.status === "Published" && (
                  <Button size="sm" variant="ghost" aria-label={`Ratings and comments for ${s.title}`} onClick={() => setRatingsFor(s.id)}>
                    Ratings
                  </Button>
                )}
                {s.status !== "Removed" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${s.title}`}
                    onClick={() => {
                      setTarget(s);
                      setReason("");
                      setError(null);
                    }}
                  >
                    Remove
                  </Button>
                )}
                {s.status === "Removed" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${s.title} for good`}
                    onClick={() => {
                      setDeleting(s);
                      setError(null);
                    }}
                  >
                    Delete
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      <PreviewModal submission={previewing} onClose={() => setPreviewing(null)} />
      <CourseReviewsModal key={ratingsFor ?? "none"} courseId={ratingsFor} actor={user} onClose={() => setRatingsFor(null)} />
      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Remove content"
        description={target ? `“${target.title}” will be removed from the platform.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={confirm}>
              Remove
            </Button>
          </>
        }
      >
        {error && (
          <Alert tone="danger" className="mb-3">
            {error}
          </Alert>
        )}
        <TextAreaField label="Reason (recorded, and shown to the Tutor)" required rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete for good"
        description={deleting ? `“${deleting.title}” is deleted now, with its files, subtitles, comments and learners' progress. This can't be undone.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={busy} onClick={deleteForGood}>
              Delete for good
            </Button>
          </>
        }
      >
        {error && (
          <Alert tone="danger" className="mb-3">
            {error}
          </Alert>
        )}
        {deleting && (
          <p className="text-body-md text-body">
            {deleting.deletesAt ? `If you wait, it is deleted by itself on ${formatDate(deleting.deletesAt)}. Until then the Tutor may appeal; deleting it now ends that.` : "It stays in this list until you delete it."}
          </p>
        )}
      </Modal>
    </div>
  );
}
