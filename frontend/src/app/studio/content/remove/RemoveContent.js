"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, SearchX } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatCount, formatDate } from "@/lib/format";
import { Alert, Card, EmptyState, StatusPill } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";

/**
 * Delete confirmation (H14, M3-FE-6): what is being removed, what happens next, and an explicit confirmation. A Tutor removes
 * their own drafts (deleted for good), returned content and published content (it leaves the catalog; learners who enrolled
 * lose access to it). Content under review can't be removed until the decision.
 */
export function RemoveContent() {
  const { user } = useSession();
  const id = useSearchParams().get("id");
  const item = useSubmissions().find((s) => s.id === id && s.tutorId === user.tutorId);
  const course = item?.type === "Course" ? api.catalog.getCourse(item.id) : null;
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  if (!item || item.status === "Removed") {
    return <EmptyState icon={SearchX} title="Nothing to remove" description="This content was already removed, or it is not yours." action={<Button href="/studio/content">Back to Content</Button>} />;
  }
  const removable = ["Draft", "Rejected", "Published"].includes(item.status);
  const consequences =
    item.status === "Draft"
      ? ["The draft and its details are deleted for good."]
      : item.status === "Rejected"
        ? ["The returned content and the reviewers' feedback are removed from your list."]
        : [
            "It leaves the catalog and search at once.",
            item.type === "Course" ? `Learners who enrolled${course?.enrolledCount ? ` (${formatCount(course.enrolledCount)})` : ""} can no longer open it.` : "Learners can no longer watch it, and links to it stop working.",
            "Its views, likes and comments stay recorded but are no longer shown.",
          ];

  const remove = async () => {
    if (!understood) return setError("Tick the box to confirm.");
    setBusy(true);
    setError(null);
    try {
      if (item.status === "Draft") await api.review.deleteDraft(user.tutorId, item.id);
      else await api.review.remove(user, item.id);
      router.push("/studio/content");
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Button variant="ghost" size="sm" href="/studio/content" className="mb-4">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to Content
      </Button>
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex items-start gap-3">
          <span className="rounded-full bg-danger-bg p-2 text-danger-fg">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-headline-md">Remove this {item.type === "Course" ? "course" : "video"}?</h1>
            <p className="mt-1 text-body-md text-body">“{item.title}”</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 rounded-control border border-line p-3 text-body-md sm:grid-cols-3">
          <div>
            <dt className="text-caption-md text-muted">Status</dt>
            <dd>
              <StatusPill status={item.status} />
            </dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Type</dt>
            <dd className="text-ink">{item.type}</dd>
          </div>
          <div>
            <dt className="text-caption-md text-muted">Submitted</dt>
            <dd className="text-ink">{item.submittedAt ? formatDate(item.submittedAt) : "Not yet"}</dd>
          </div>
        </dl>
        {removable ? (
          <>
            <div>
              <h2 className="text-body-lg font-semibold text-ink">What happens</h2>
              <ul className="mt-2 list-disc pl-5 text-body-md text-body">
                {consequences.map((c) => (
                  <li key={c}>{c}</li>
                ))}
                <li>This can&apos;t be undone here. To publish it again, create and submit it again.</li>
              </ul>
            </div>
            <Checkbox label="I understand. Remove it." checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" href="/studio/content">
                Cancel
              </Button>
              <Button variant="danger" loading={busy} onClick={remove}>
                Remove {item.type === "Course" ? "course" : "video"}
              </Button>
            </div>
          </>
        ) : (
          <Alert tone="info">Content under review can&apos;t be removed. Wait for the decision first.</Alert>
        )}
      </Card>
    </div>
  );
}
