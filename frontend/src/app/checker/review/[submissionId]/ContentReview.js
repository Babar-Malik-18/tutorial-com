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
import { SmartPlayer } from "@/components/watch/SmartPlayer";
import { Alert, Badge, Card, EmptyState, PageHeader, StatusPill } from "@/components/ui/display";

const RECOMMENDATIONS = [
  { value: "Approve", label: "Recommend approval", description: "The content is accurate and suitable to publish.", icon: CheckCircle2 },
  { value: "Reject", label: "Recommend rejection", description: "The tutor must correct the content before it can be published.", icon: XCircle },
];

const NO_LANGUAGES = [];

/** Everything the Checker can play: the video itself, or each course lesson that has a file. */
function playableItems(submission) {
  if (submission.type !== "Course") return submission.file?.uploadId ? [{ id: submission.file.uploadId, label: submission.title }] : [];
  return (submission.sections ?? []).flatMap((section, s) =>
    (section.lessons ?? []).filter((l) => l.file?.uploadId).map((l, i) => ({ id: l.file.uploadId, label: `${s + 1}.${i + 1} ${l.title || "Untitled lesson"}` })),
  );
}

/** The submitted video, played from storage so the Checker reviews exactly what students would see (M3-FE-4). */
function ReviewPreview({ submission }) {
  const items = playableItems(submission);
  const [picked, setPicked] = useState(items[0]?.id ?? "");
  const current = items.find((i) => i.id === picked) ?? items[0];
  const src = current && api.uploads.mediaUrl ? api.uploads.mediaUrl(current.id) : null;
  return (
    <div className="flex flex-col gap-3">
      {items.length > 1 && <SelectField label="Lesson to preview" value={current.id} onChange={(e) => setPicked(e.target.value)} options={items.map((i) => ({ value: i.id, label: i.label }))} />}
      <SmartPlayer
        key={current?.id ?? "none"}
        title={current?.label ?? submission.title}
        src={src}
        languages={NO_LANGUAGES}
        language="off"
        onLanguage={() => {}}
        cuesFor={() => NO_LANGUAGES}
        poster={api.uploads.thumbnailSrc?.(submission) ?? undefined}
        emptyMessage={items.length ? "The preview is available in the full platform. The demo does not store video files." : "No video file is attached to this submission."}
      />
    </div>
  );
}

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
      <PageHeader title={submission.title} description={`${submission.type} submitted by ${tutor?.name ?? "Unknown tutor"} on ${formatDate(submission.submittedAt)}`} actions={<StatusPill status={submission.status} />} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="p-5">
          <ReviewPreview submission={submission} />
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
