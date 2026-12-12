import { BookOpen, PlayCircle } from "lucide-react";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/display";

/**
 * A submission's thumbnail and title in review tables, so content is recognizable at a glance; marked when it is an edit of
 * content that is already published (M3-FE-8). Items without a thumbnail show a type icon instead.
 */
export function SubmissionTitle({ submission }) {
  const src = api.uploads.thumbnailSrc?.(submission) ?? null;
  const Icon = submission.type === "Course" ? BookOpen : PlayCircle;
  return (
    <span className="flex items-center gap-3">
      <span className="relative flex aspect-video w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-navy to-primary text-white/85">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed-in media and data URLs, not optimizable by next/image
          <img src={src} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <Icon className="size-5" aria-hidden="true" />
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="line-clamp-2 font-medium text-ink">{submission.title}</span>
        {submission.revisionOf && (
          <span>
            <Badge tone="info">Edit of published</Badge>
          </span>
        )}
      </span>
    </span>
  );
}
