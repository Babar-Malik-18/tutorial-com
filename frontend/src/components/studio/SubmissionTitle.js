import { Badge } from "@/components/ui/display";

/** A submission's title in review tables, marked when it is an edit of content that is already published (M3-FE-8). */
export function SubmissionTitle({ submission }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="font-medium text-ink">{submission.title}</span>
      {submission.revisionOf && <Badge tone="info">Edit of published</Badge>}
    </span>
  );
}
