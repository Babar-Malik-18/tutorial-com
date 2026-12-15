"use client";

import { useState } from "react";
import { ArrowLeft, CheckCircle2, FileSearch, XCircle } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useSubmissions } from "@/lib/hooks";
import { formatDate, formatDurationLong } from "@/lib/format";
import { REVIEW_COMMENT_MAX, validateReview } from "@/lib/validation";
import { Button } from "@/components/ui/Button";
import { Checkbox, RadioCards, SelectField, TextAreaField } from "@/components/ui/Field";
import { REVIEW_CRITERIA, REVIEW_CRITERIA_IDS } from "@/lib/reviewCriteria";
import { ContentPreview } from "@/components/watch/ContentPreview";
import { LessonChecklist } from "@/components/review/LessonChecklist";
import { ChangeSummary } from "@/components/review/ChangeSummary";
import { reviewProgressOf } from "@/lib/governance";
import { Alert, Badge, Card, EmptyState, PageHeader, StatusPill } from "@/components/ui/display";

const RECOMMENDATIONS = [
  { value: "Approve", label: "Recommend approval", description: "The content is accurate and suitable to publish.", icon: CheckCircle2 },
  { value: "Reject", label: "Recommend rejection", description: "The tutor must correct the content before it can be published.", icon: XCircle },
];

export function ContentReview({ submissionId }) {
  const { user } = useSession();
  const submission = useSubmissions().find((s) => s.id === submissionId);
  const [form, setForm] = useState({ recommendation: "", comments: "", criteria: [] });
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const back = (
    <Button href="/checker/queue" variant="ghost" size="sm">
      <ArrowLeft className="size-4" aria-hidden="true" /> Back to queue
    </Button>
  );

  if (!submission) {
    return <EmptyState icon={FileSearch} title="Submission not found" description="It may have been removed or the link is wrong." action={back} />;
  }
  if (submission.checkerId !== user.id) {
    return (
      <div className="mx-auto max-w-3xl">
        {back}
        <Alert tone="danger" title="Not assigned to you" className="mt-4">
          Only the Content Checker the administrator assigned can review this submission.
        </Alert>
      </div>
    );
  }

  const tutor = api.catalog.getTutor(submission.tutorId) ?? (submission.tutorName ? { name: submission.tutorName } : null);
  const category = api.catalog.getCategory(submission.categoryId);
  const canReview = submission.status === "WithChecker";
  const progress = reviewProgressOf(submission);
  const lessonsLeft = progress ? progress.total - progress.reviewed : 0;

  const submit = async (event) => {
    event.preventDefault();
    const found = validateReview(form);
    if (form.recommendation === "Approve" && form.criteria.length < REVIEW_CRITERIA_IDS.length) found.criteria = "Confirm every criterion before recommending approval, or recommend rejection.";
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await api.review.submitRecommendation(submission.id, user.id, { recommendation: form.recommendation, comments: form.comments });
      setSent(true);
    } catch (error) {
      setFailure(error.message || "Your review could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      {back}
      <PageHeader
        title={submission.title}
        description={`${submission.revisionOf ? `Edit of a published ${submission.type.toLowerCase()}` : submission.type} submitted by ${tutor?.name ?? "Unknown tutor"} on ${formatDate(submission.submittedAt)}`}
        actions={
          <span className="flex items-center gap-2">
            {submission.revisionOf && <Badge tone="info">Edit review</Badge>}
            {submission.urgent && <Badge tone="danger">Urgent</Badge>}
            <StatusPill status={submission.status} />
          </span>
        }
      />

      {submission.revisionOf && (
        <Card className="mb-6 p-5">
          <h2 className="text-headline-sm">What changed</h2>
          <p className="mt-1 mb-3 text-body-md text-muted">This content is already published. Review these changes; the video itself cannot change in an edit.</p>
          <ChangeSummary changes={submission.changes} />
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="p-5">
          <ContentPreview submission={submission} />
          <h2 className="mt-5 text-headline-sm">Description</h2>
          <p className="mt-1 text-body-md text-body">{submission.description}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-body-md sm:grid-cols-4">
            {[
              ["Type", submission.type],
              ["Language", category?.name],
              ["Length", formatDurationLong(submission.durationSec)],
              ["Tutor", tutor?.name],
            ].map(([term, detail]) => (
              <div key={term}>
                <dt className="text-caption-md text-muted">{term}</dt>
                <dd className="font-medium text-ink">{detail}</dd>
              </div>
            ))}
          </dl>
          {submission.type === "Course" && <LessonChecklist submission={submission} checkerId={user.id} />}
        </Card>

        <Card className="p-5">
          {canReview ? (
            <form onSubmit={submit} noValidate className="flex flex-col gap-4">
              <h2 className="text-headline-sm">Your review</h2>
              {failure && <Alert tone="danger">{failure}</Alert>}
              <fieldset className="flex flex-col gap-2" aria-describedby={errors.criteria ? "criteria-error" : undefined}>
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-body-md font-semibold text-ink">
                    Criteria met <span className="font-normal text-muted">({form.criteria.length}/{REVIEW_CRITERIA_IDS.length})</span>
                  </legend>
                  <button type="button" className="text-caption-md font-medium text-primary hover:underline" onClick={() => setForm((f) => ({ ...f, criteria: f.criteria.length === REVIEW_CRITERIA_IDS.length ? [] : REVIEW_CRITERIA_IDS }))}>
                    {form.criteria.length === REVIEW_CRITERIA_IDS.length ? "Clear all" : "Mark all as met"}
                  </button>
                </div>
                {REVIEW_CRITERIA.map((c) => (
                  <Checkbox
                    key={c.id}
                    label={c.title}
                    checked={form.criteria.includes(c.id)}
                    title={c.text}
                    onChange={(e) => setForm((f) => ({ ...f, criteria: e.target.checked ? [...f.criteria, c.id] : f.criteria.filter((id) => id !== c.id) }))}
                  />
                ))}
                {errors.criteria && (
                  <p id="criteria-error" className="text-caption-md font-medium text-danger-fg" role="alert">
                    {errors.criteria}
                  </p>
                )}
                <a href="/checker/criteria" target="_blank" rel="noopener" className="text-caption-md text-primary hover:underline">
                  What each criterion means
                </a>
              </fieldset>
              <RadioCards
                legend="Recommendation"
                name="recommendation"
                value={form.recommendation}
                onChange={(recommendation) => setForm((f) => ({ ...f, recommendation }))}
                options={RECOMMENDATIONS}
                error={errors.recommendation}
                columns={1}
              />
              <TextAreaField
                label="Comments for the administrator"
                required
                maxLength={REVIEW_COMMENT_MAX}
                hint="Explain your recommendation. The tutor sees these comments if the content is returned."
                value={form.comments}
                onChange={(e) => setForm((f) => ({ ...f, comments: e.target.value }))}
                error={errors.comments}
              />
              {form.recommendation === "Approve" && lessonsLeft > 0 && (
                <Alert tone="warning">
                  {lessonsLeft} {lessonsLeft === 1 ? "lesson is" : "lessons are"} not ticked as reviewed yet. The administrator will see that you recommended approval before checking every lesson.
                </Alert>
              )}
              <Button type="submit" loading={busy}>
                Send to administrator
              </Button>
            </form>
          ) : (
            <div className="flex flex-col gap-3">
              <h2 className="text-headline-sm">Your review</h2>
              {sent && <Alert tone="success">Your recommendation was sent to the administrator.</Alert>}
              {submission.recommendation ? (
                <>
                  <p className="text-body-md">
                    Recommendation:{" "}
                    <Badge tone={submission.recommendation === "Approve" ? "success" : "danger"}>{submission.recommendation}</Badge>
                  </p>
                  <p className="text-body-md text-body">{submission.checkerComments}</p>
                  <p className="text-caption-md text-muted">Reviewed {formatDate(submission.reviewedAt)}</p>
                </>
              ) : (
                <p className="text-body-md text-muted">This submission is not waiting for your review.</p>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
