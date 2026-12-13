/**
 * Staff governance and moderation rules (owner's decisions, 2026-12-13; there is no super admin: the Admin manages the
 * Content Checkers and makes every content decision). The API enforces the same values.
 */
export const CHECKER_LIMIT = 5;
export const APPEAL_WINDOW_DAYS = 30;

/** Warnings to a Content Checker, by weight. At WARNING_LIMIT active points the Admin decides to keep or remove them. */
export const WARNING_LIMIT = 3;
export const WARNING_LEVELS = Object.freeze([
  { id: "warning", label: "Warning", points: 1, tone: "warning" },
  { id: "serious", label: "Serious warning", points: 2, tone: "danger" },
  { id: "critical", label: "Critical warning", points: 3, tone: "danger" },
]);
export const warningLevel = (id) => WARNING_LEVELS.find((l) => l.id === id) ?? WARNING_LEVELS[0];
export const warningPoints = (list) => list.filter((w) => !w.clearedAt).reduce((n, w) => n + warningLevel(w.level).points, 0);

/**
 * Reported content reaches the Admin after more than 5 unreviewed reports and is sorted by severity:
 * Warning (more than 5), Serious (more than 50), Critical (more than 1000). Mostly severe reasons raise it one level.
 */
export const SEVERITY = Object.freeze([
  { id: "critical", label: "Critical", over: 1000, tone: "danger" },
  { id: "serious", label: "Serious", over: 50, tone: "danger" },
  { id: "warning", label: "Warning", over: 5, tone: "warning" },
]);
export const REPORT_THRESHOLD = 5;
const LEVEL_ORDER = ["warning", "serious", "critical"];
const SEVERE_REASONS = ["hateful", "dangerous", "sexual"];
export const severityLabel = (id) => SEVERITY.find((s) => s.id === id) ?? null;
export function severityOf(pending, reasons = {}) {
  const base = SEVERITY.find((s) => pending > s.over)?.id ?? null;
  if (!base) return null;
  const severe = SEVERE_REASONS.reduce((n, r) => n + (reasons[r] ?? 0), 0);
  return pending > 0 && severe * 2 >= pending ? LEVEL_ORDER[Math.min(2, LEVEL_ORDER.indexOf(base) + 1)] : base;
}
export const severityRank = (id) => LEVEL_ORDER.indexOf(id);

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
