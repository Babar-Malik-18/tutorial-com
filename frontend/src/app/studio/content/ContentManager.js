"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions, useCatalog } from "@/lib/hooks";
import { formatCount, formatDate, formatPrice } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Alert, Badge, PageHeader, StatusPill } from "@/components/ui/display";
import { DataTable } from "@/components/ui/Table";
import { SubmissionTitle } from "@/components/studio/SubmissionTitle";
import { PreviewModal } from "@/components/watch/ContentPreview";
import { CourseReviewsModal, StarRating, useCourseRating } from "@/components/course/Rating";
import { AppealModal } from "./AppealModal";

/** Tutor content manager: own published courses and every submission, with edit and remove (M3-FE-6/8/10). Own records only. */
export function ContentManager() {
  useCatalog(); // re-render when the live catalog loads or changes
  const { user } = useSession();
  const published = api.catalog.listByTutor(user.tutorId);
  const mine = useSubmissions().filter((s) => s.tutorId === user.tutorId);
  const items = mine.filter((s) => s.status !== "Removed");
  // Removed by an administrator (after reports or directly): the Tutor sees the reason and can appeal (owner's decision, 2026-12-13).
  const removedByAdmin = mine.filter((s) => s.status === "Removed" && (s.removedByAdmin ?? Boolean(s.removedBy && s.removedBy !== user.id)));
  const [previewing, setPreviewing] = useState(null);
  const [ratingsFor, setRatingsFor] = useState(null);
  const [appealing, setAppealing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [opening, setOpening] = useState(null);
  const router = useRouter();

  /** Published content is edited through a revision that goes back to review; the live version stays (M3-FE-8). */
  const edit = async (s) => {
    setOpening(s.id);
    setNotice(null);
    try {
      const revision = await api.review.revise(user.tutorId, s.id);
      if (!["Draft", "Rejected"].includes(revision.status)) {
        setNotice({ tone: "info", text: `Your changes to “${s.title}” are being reviewed. You can edit again once the review is finished.` });
        setOpening(null);
        return;
      }
      router.push(`/studio/new?draft=${revision.id}`);
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
      setOpening(null);
    }
  };

  /** Pull an edit that is still under review back to a Draft (owner's request, 2026-12-15); the live version is untouched. */
  const withdraw = async (s) => {
    setOpening(s.id);
    setNotice(null);
    try {
      await api.review.withdraw(user.tutorId, s.id);
      setNotice({ tone: "success", text: `Your changes to “${s.title}” were withdrawn from review. They are saved as a draft: edit them again or delete the draft.` });
    } catch (error) {
      setNotice({ tone: "danger", text: error.message });
    } finally {
      setOpening(null);
    }
  };
  const inReview = (s) => ["Submitted", "WithChecker", "AwaitingAdmin"].includes(s.status);

  const canRemove = (s) => ["Draft", "Rejected", "Published"].includes(s.status);
  // An edit of published content that is under review: the live item shows that instead of a second Edit.
  const revisionInReview = (s) => mine.some((r) => r.revisionOf === s.id && ["Submitted", "WithChecker", "AwaitingAdmin"].includes(r.status));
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
          { key: "rating", header: "Rating", render: (c) => <CourseRatingCell course={c} /> },
          {
            key: "ratings",
            header: <span className="sr-only">Ratings</span>,
            render: (c) => (
              <Button size="sm" variant="ghost" aria-label={`Ratings and comments for ${c.title}`} onClick={() => setRatingsFor(c.id)}>
                Ratings
              </Button>
            ),
          },
        ]}
      />

      <h2 className="mt-8 mb-1 text-headline-sm">Submissions</h2>
      <p className="mb-3 text-body-md text-muted">
        Drafts and returned content can be edited. Published content can be edited too: your changes are reviewed before they replace the live version. The video itself can&apos;t be replaced in an edit, only its details. You can withdraw changes that are still in review.
      </p>
      <DataTable
        caption="Your submissions"
        rows={items}
        empty="You have no submissions yet."
        columns={[
          {
            key: "title",
            header: "Title",
            render: (s) => (
              <span className="flex flex-wrap items-center gap-2">
                <SubmissionTitle submission={s} />
                {s.revisionOf && <Badge tone="info">Edit</Badge>}
              </span>
            ),
          },
          { key: "type", header: "Type" },
          { key: "submittedAt", header: "Submitted", render: (s) => formatDate(s.submittedAt) },
          { key: "status", header: "Status", render: (s) => <StatusPill status={s.status} preparing={s.preparing} /> },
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
                {s.status === "Published" && revisionInReview(s) && <Badge tone="info">Changes in review</Badge>}
                {s.revisionOf && inReview(s) && !s.recommendation && (
                  <Button size="sm" variant="ghost" loading={opening === s.id} aria-label={`Withdraw the changes to ${s.title}`} onClick={() => withdraw(s)}>
                    Withdraw
                  </Button>
                )}
                {s.status === "Published" && !revisionInReview(s) && (
                  <Button size="sm" variant="secondary" loading={opening === s.id} aria-label={`Edit ${s.title}`} onClick={() => edit(s)}>
                    Edit
                  </Button>
                )}
                {canRemove(s) && (
                  <Button size="sm" variant="ghost" aria-label={`Remove ${s.title}`} href={`/studio/content/remove?id=${encodeURIComponent(s.id)}`}>
                    Remove
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      {removedByAdmin.length > 0 && (
        <>
          <h2 className="mt-8 mb-1 text-headline-sm">Removed by an administrator</h2>
          <p className="mb-3 text-body-md text-muted">You can appeal a removal within 30 days. If the first appeal is rejected, you can appeal once more 30 days after that decision. When the time to appeal is over, the content is deleted for good.</p>
          <DataTable
            caption="Content removed by an administrator"
            rows={removedByAdmin}
            columns={[
              { key: "title", header: "Title", render: (s) => <span className="font-medium text-ink">{s.title}</span> },
              { key: "removedAt", header: "Removed", render: (s) => (
                  <>
                    {formatDate(s.removedAt)}
                    {s.deletesAt && <span className="block text-caption-md text-muted">Deleted for good on {formatDate(s.deletesAt)}</span>}
                  </>
                ) },
              { key: "reason", header: "Reason", render: (s) => <span className="text-body">{s.removalReason || "No reason recorded."}</span> },
              {
                key: "appeal",
                header: <span className="sr-only">Appeal</span>,
                render: (s) => (
                  <Button size="sm" variant="secondary" aria-label={`Appeal the removal of ${s.title}`} onClick={() => setAppealing(s)}>
                    Appeal
                  </Button>
                ),
              },
            ]}
          />
        </>
      )}
      <PreviewModal submission={previewing} onClose={() => setPreviewing(null)} />
      <CourseReviewsModal key={ratingsFor ?? "none"} courseId={ratingsFor} actor={user} onClose={() => setRatingsFor(null)} />
      <AppealModal key={appealing?.id ?? "none"} content={appealing} actor={user} onClose={() => setAppealing(null)} onSent={(text) => setNotice({ tone: "success", text })} />
    </div>
  );
}

function CourseRatingCell({ course }) {
  const rating = useCourseRating(course);
  return <StarRating rating={rating} size="sm" />;
}
