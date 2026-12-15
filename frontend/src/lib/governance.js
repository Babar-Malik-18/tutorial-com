/**
 * Staff governance and moderation rules (owner's decisions, 2026-12-13; there is no super admin: the Admin manages the
 * Content Checkers and makes every content decision). The API enforces the same values.
 */
export const CHECKER_LIMIT = 5;

/**
 * How much of a Checker's limit an item takes (owner's decision, 2026-12-15): a video is 1; a course counts its lessons, up to
 * the whole limit. A course of 5 or more lessons is the Checker's only task until the review goes back to the Admin.
 */
export const lessonCountOf = (item) => (item?.sections ?? []).reduce((n, s) => n + (s?.lessons?.length ?? 0), 0);
export const reviewWeight = (item) => (item?.type === "Course" ? Math.min(CHECKER_LIMIT, Math.max(1, lessonCountOf(item))) : 1);

/** Each lesson of a course by its position, "section:lesson" (content can't change while it is under review). */
export const lessonKeysOf = (item) => (item?.sections ?? []).flatMap((s, i) => (s?.lessons ?? []).map((_l, j) => `${i}:${j}`));
/** "4/9 lessons reviewed" (owner's request, 2026-12-15): null for a video or a course without a Checker. */
export function reviewProgressOf(item) {
  if (item?.type !== "Course" || !item.checkerId) return null;
  return item.reviewProgress ?? { reviewed: (item.reviewedLessons ?? []).length, total: lessonKeysOf(item).length };
}
/** Review queues (owner's request, 2026-12-15): urgent first, then whatever has waited longest. */
export const waitingSince = (item) => item?.assignedAt ?? item?.submittedAt ?? "";
export const queueOrder = (a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent)) || String(waitingSince(a)).localeCompare(String(waitingSince(b)));

/** A Checker's load for the Admin's lists, e.g. "3/5 · 1 course, 2 videos" or "5/5 · reviewing a course". */
export function workLabel(c) {
  const load = c.load ?? 0;
  if (c.courseFull) return `${load}/${CHECKER_LIMIT} · reviewing a course`;
  const parts = [c.courses ? `${c.courses} course${c.courses === 1 ? "" : "s"}` : null, c.videos ? `${c.videos} video${c.videos === 1 ? "" : "s"}` : null].filter(Boolean);
  return `${load}/${CHECKER_LIMIT}${parts.length ? ` · ${parts.join(", ")}` : ""}`;
}
export const APPEAL_WINDOW_DAYS = 30;

/**
 * Warnings to a Content Checker (owner's decision, 2026-12-13): every warning is one point, and the active count sets the
 * stage: 1 Warning (yellow), 2 Critical warning (orange), 3 Serious warning (red); the 4th suspends the Checker (dark red).
 * Removing a warning lowers the stage; below 4 a warning suspension is lifted.
 */
export const WARNING_LIMIT = 4;
export const WARNING_STAGES = Object.freeze([
  { id: "none", label: "No warnings", tone: "neutral" },
  { id: "warning", label: "Warning", tone: "caution" },
  { id: "critical", label: "Critical warning", tone: "warning" },
  { id: "serious", label: "Serious warning", tone: "danger" },
  { id: "suspended", label: "Suspended", tone: "severe" },
]);
export const warningStage = (count) => WARNING_STAGES[Math.min(Math.max(count ?? 0, 0), WARNING_LIMIT)];
export const stageById = (id) => WARNING_STAGES.find((s) => s.id === id) ?? WARNING_STAGES[1];
export const activeCount = (list) => list.filter((w) => !w.clearedAt).length;

/**
 * Reported content reaches the Admin at 5 unreviewed reports, in lists by count (owner's decision, 2026-12-13):
 * Warning (5 or more, yellow), Critical (50 or more, orange), Serious (100 or more, red).
 */
export const SEVERITY = Object.freeze([
  { id: "serious", label: "Serious", atLeast: 100, tone: "danger" },
  { id: "critical", label: "Critical", atLeast: 50, tone: "warning" },
  { id: "warning", label: "Warning", atLeast: 5, tone: "caution" },
]);
export const REPORT_THRESHOLD = 5;
const LEVEL_ORDER = ["warning", "critical", "serious"];
export const severityLabel = (id) => SEVERITY.find((s) => s.id === id) ?? null;
export const severityOf = (pending) => SEVERITY.find((s) => pending >= s.atLeast)?.id ?? null;
export const severityRank = (id) => LEVEL_ORDER.indexOf(id);

/** A Content Checker's opinion on a reported item the Admin forwarded; the Admin still decides. */
export const OPINIONS = Object.freeze([
  { id: "allow", label: "Allow it" },
  { id: "warn", label: "Warn the Tutor" },
  { id: "remove", label: "Remove it" },
]);
export const opinionLabel = (id) => OPINIONS.find((o) => o.id === id)?.label ?? id;

export const REPORT_REASONS = Object.freeze([
  { id: "wrong", label: "Wrong or misleading information" },
  { id: "spam", label: "Spam or scam" },
  { id: "off-topic", label: "Not about programming" },
  { id: "hateful", label: "Hateful or abusive" },
  { id: "dangerous", label: "Violent or dangerous" },
  { id: "sexual", label: "Sexual content" },
  { id: "copyright", label: "Copied or stolen content" },
  { id: "other", label: "Something else" },
]);
export const reasonLabel = (id) => REPORT_REASONS.find((r) => r.id === id)?.label ?? id;

export const REQUEST_KINDS = Object.freeze({ password: "New password", email: "New sign-in email" });

/** Content Checkers ask the Admin to change their password or email; Admins manage their own. */
export const isManagedStaff = (user) => Boolean(user) && Boolean(user.roles?.includes("checker")) && !user.roles?.includes("admin");
