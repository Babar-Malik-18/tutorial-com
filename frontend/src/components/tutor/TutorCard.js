import Link from "next/link";
import { formatCount, pluralize } from "@/lib/format";
import { Avatar, Card } from "@/components/ui/display";

/** A Tutor in search results (G11): name, headline and what they have published, linking to their profile. */
export function TutorCard({ tutor }) {
  return (
    <Card className="relative flex items-center gap-4 p-4 transition-shadow hover:shadow-card-hover">
      <Avatar name={tutor.name} size="lg" />
      <div className="min-w-0">
        <h3 className="truncate text-body-lg font-semibold text-ink">
          <Link href={`/tutors/${encodeURIComponent(tutor.id)}`} className="after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:outline-none">
            {tutor.name}
          </Link>
        </h3>
        {tutor.headline && <p className="truncate text-body-md text-muted">{tutor.headline}</p>}
        <p className="text-caption-md text-muted">
          {pluralize(tutor.videoCount ?? 0, "video")} · {pluralize(tutor.courseCount ?? 0, "course")} · {formatCount(tutor.views ?? 0)} views
        </p>
      </div>
    </Card>
  );
}
