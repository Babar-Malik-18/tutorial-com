import Link from "next/link";
import { cn } from "@/lib/cn";

/** A Tutor's name linking to their public profile (G11). Inside a card it sits above the card's stretched link. */
export function TutorLink({ tutorId, name, className = "hover:text-ink" }) {
  if (!tutorId) return <span>{name}</span>;
  return (
    <Link href={`/tutors/${encodeURIComponent(tutorId)}`} className={cn("relative z-10 hover:underline", className)}>
      {name}
    </Link>
  );
}
