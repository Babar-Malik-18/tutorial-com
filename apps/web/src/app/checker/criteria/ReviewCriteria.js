import { Alert, Card, PageHeader } from "@/components/ui/display";

/** The eight criteria proposed in the SRS (Content Review Criteria). Wording follows the SRS. */
const CRITERIA = [
  ["Relevance", "The content must relate to the relevant programming subject and stated learning objectives."],
  ["Technical accuracy", "Programming concepts, examples, and code should be technically correct to the extent verifiable by the reviewer."],
  ["Clarity", "Explanations and lesson structure should be sufficiently clear for the intended learner."],
  ["Audio and video quality", "Audio should be understandable and important visual material, including code, should be legible."],
  ["Originality and rights", "Content should not contain identified plagiarism or unauthorized material that violates applicable rights or policy."],
  ["Privacy and safety", "Content should not expose personal or confidential information or contain prohibited material."],
  ["Metadata accuracy", "Course title, description, category, and lesson order should reasonably represent the submitted content."],
  ["Documented decision", "The checker should record a recommendation and comments, and the system should preserve the review status."],
];

export function ReviewCriteria() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Review criteria" description="What to consider when you review submitted content." />
      <Alert tone="warning" title="Proposed, pending supervisor approval" className="mb-6">
        These criteria are proposed in the SRS (TBD-09). The supervisor has not yet confirmed the checklist, whether each item is mandatory, weighted or advisory, or who has final publication authority. For now, use them as guidance: the review form records your recommendation and comments only.
      </Alert>
      <Card as="section" aria-label="Proposed review criteria" className="p-2">
        <ol className="divide-y divide-line">
          {CRITERIA.map(([title, text], i) => (
            <li key={title} className="flex gap-4 p-4">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-body-md font-semibold text-primary">
                {i + 1}
              </span>
              <div>
                <h2 className="text-body-lg font-semibold text-ink">{title}</h2>
                <p className="mt-0.5 text-body-md text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
