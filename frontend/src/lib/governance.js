/** Staff governance and moderation rules (owner's decisions, 2026-12-13). The API enforces the same values. */
export const CHECKER_LIMIT = 5;
export const WARNING_LIMIT = 3;
export const APPEAL_WINDOW_DAYS = 30;
/** Admins act after more than `admin` reports; the super admin sees items over `superAdmin`; over `noSkip` they can't skip. */
export const MODERATION = Object.freeze({ admin: 5, superAdmin: 50, noSkip: 1000 });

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

export const REQUEST_KINDS = Object.freeze({ password: "New password", email: "New sign-in email", checkers: "More Content Checkers" });

/** Admins and Checkers (not the super admin) ask the super admin to change their password or email. */
export const isManagedStaff = (user) => Boolean(user) && !user.superAdmin && Boolean(user.roles?.includes("admin") || user.roles?.includes("checker"));
