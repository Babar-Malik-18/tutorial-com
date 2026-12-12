import { CheckCircle2, ClipboardCheck } from "lucide-react";
import { Card, PageHeader } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { REVIEW_CRITERIA } from "@/lib/reviewCriteria";

/** The review standard every submission is checked against (J04, BR-04). The same list is the checklist on the review form. */
export function ReviewCriteria() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Review criteria"
        description="The standard every submission is checked against before it reaches students."
        actions={
          <Button href="/checker/queue">
            <ClipboardCheck className="size-4" aria-hidden="true" /> Open review queue
          </Button>
        }
      />

      <Card className="mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <ClipboardCheck className="size-6" aria-hidden="true" />
        </div>
        <div className="flex-1">
          <h2 className="text-body-lg font-semibold text-ink">How a review works</h2>
          <ol className="mt-2 grid gap-2 text-body-md text-body sm:grid-cols-3">
            <li><span className="font-semibold text-ink">1. Watch</span> the full submission in the review page.</li>
            <li><span className="font-semibold text-ink">2. Check</span> it against each criterion below.</li>
            <li><span className="font-semibold text-ink">3. Recommend</span> approval or rejection with comments. The administrator makes the final decision.</li>
          </ol>
        </div>
      </Card>

      <ol className="grid gap-4 md:grid-cols-2" aria-label="Review criteria">
        {REVIEW_CRITERIA.map((c, i) => {
          const Icon = c.icon;
          return (
            <li key={c.id}>
              <Card className="h-full p-5">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-caption-md font-semibold text-muted">Criterion {i + 1}</p>
                    <h2 className="text-body-lg font-semibold text-ink">{c.title}</h2>
                  </div>
                </div>
                <p className="mt-3 text-body-md text-body">{c.text}</p>
                <ul className="mt-3 flex flex-col gap-1.5">
                  {c.checks.map((check) => (
                    <li key={check} className="flex items-start gap-2 text-body-md text-muted">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-fg" aria-hidden="true" />
                      {check}
                    </li>
                  ))}
                </ul>
              </Card>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 text-caption-md text-muted">To recommend approval, confirm every criterion on the review form. If any criterion is not met, recommend rejection and explain what the tutor should change.</p>
    </div>
  );
}
