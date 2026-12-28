import { Bell, Clapperboard, GraduationCap, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";

const KIND = {
  content: { label: "Content", icon: Clapperboard, tint: "bg-primary-soft text-primary" },
  course: { label: "Course", icon: GraduationCap, tint: "bg-success-bg text-success-fg" },
  account: { label: "Account", icon: UserRound, tint: "bg-warning-bg text-warning-fg" },
};
const OTHER = { label: "Update", icon: Bell, tint: "bg-neutral-bg text-body" };

export const noticeKind = (category) => KIND[category] ?? OTHER;

/** The round icon that shows what a notification is about (M9-FE-3). */
export function NoticeIcon({ category, className }) {
  const { icon: Icon, tint } = noticeKind(category);
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tint, className)}>
      <Icon className="size-4.5" aria-hidden="true" />
    </span>
  );
}
