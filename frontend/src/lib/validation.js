/** Client-side validation (SRS UI-15). The API validates again on the server in Phase 5. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isEmail(value) {
  return EMAIL_RE.test(value.trim());
}

/** Password rule: at least 8 characters, with a letter and a number. */
export function passwordIssues(password) {
  const issues = [];
  if (password.length < 8) issues.push("at least 8 characters");
  if (!/[A-Za-z]/.test(password)) issues.push("a letter");
  if (!/\d/.test(password)) issues.push("a number");
  return issues;
}

/** 0–4 strength score for the sign-up meter. */
export function passwordStrength(password) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = "Enter your email address.";
  else if (!isEmail(email)) errors.email = "Enter a valid email address.";
  if (!password) errors.password = "Enter your password.";
  return errors;
}

export function validateSignup({ name, email, password, confirm, terms }) {
  const errors = {};
  if (name.trim().length < 2) errors.name = "Enter your full name.";
  if (!email.trim()) errors.email = "Enter your email address.";
  else if (!isEmail(email)) errors.email = "Enter a valid email address.";
  const issues = passwordIssues(password);
  if (issues.length) errors.password = `Password needs ${issues.join(", ")}.`;
  if (!confirm) errors.confirm = "Confirm your password.";
  else if (confirm !== password) errors.confirm = "Passwords do not match.";
  if (!terms) errors.terms = "You must accept the terms to create an account.";
  return errors;
}

export function formatCardNumber(value) {
  return value
    .replace(/\D/g, "")
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function formatExpiry(value) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

/** Luhn checksum for card numbers. */
export function luhnValid(number) {
  const digits = number.replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return digits.length >= 12 && sum % 10 === 0;
}

export function validateCheckout({ name, cardNumber, expiry, cvc }, now = new Date()) {
  const errors = {};
  if (name.trim().length < 2) errors.name = "Enter the name shown on the card.";
  if (!luhnValid(cardNumber)) errors.cardNumber = "Enter a valid card number.";
  const match = /^(\d{2})\/(\d{2})$/.exec(expiry);
  if (!match) errors.expiry = "Use the format MM/YY.";
  else {
    const month = Number(match[1]);
    const year = 2000 + Number(match[2]);
    const endOfMonth = new Date(Date.UTC(year, month, 1));
    if (month < 1 || month > 12) errors.expiry = "Enter a valid month.";
    else if (endOfMonth <= now) errors.expiry = "This card has expired.";
  }
  if (!/^\d{3,4}$/.test(cvc)) errors.cvc = "Enter the 3- or 4-digit code.";
  return errors;
}

/**
 * Returns a safe same-origin path for a post-sign-in redirect, or null.
 * Rejects absolute and protocol-relative URLs, backslashes (browsers treat
 * "/\evil.com" as "//evil.com") and control characters.
 */
export function safeRedirectPath(next, origin = "http://localhost") {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//")) return null;
  for (const ch of next) {
    const code = ch.charCodeAt(0);
    if (ch === "\\" || code < 0x20 || code === 0x7f) return null;
  }
  try {
    const url = new URL(next, origin);
    if (url.origin !== new URL(origin).origin) return null;
    // Dot segments can normalise to a protocol-relative path ("/.//x" -> "//x").
    if (url.pathname.startsWith("//")) return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export const REVIEW_COMMENT_MIN = 10;
export const REVIEW_COMMENT_MAX = 2000;

/** Checker review (M3-FE-4): a result is required, with comments explaining it. */
export function validateReview({ recommendation, comments } = {}) {
  const errors = {};
  if (recommendation !== "Approve" && recommendation !== "Reject") errors.recommendation = "Choose a recommendation.";
  const text = typeof comments === "string" ? comments.trim() : "";
  if (text.length < REVIEW_COMMENT_MIN) errors.comments = `Write at least ${REVIEW_COMMENT_MIN} characters explaining your recommendation.`;
  else if (text.length > REVIEW_COMMENT_MAX) errors.comments = `Keep comments under ${REVIEW_COMMENT_MAX} characters.`;
  return errors;
}

/**
 * Admin decision (M3-FE-5, D3). Publishing needs a Checker "Approve"; returning to
 * the tutor needs a note; reassigning needs a different checker.
 */
export function validateDecision({ decision, note, checkerId } = {}, submission, checkers = []) {
  const errors = {};
  const text = typeof note === "string" ? note.trim() : "";
  // The Admin may publish at any review stage, also without or against a Checker's Approve (D3 as revised 2026-12-12).
  if (decision === "Publish") {
    if (!submission) errors.decision = "Choose a decision.";
  } else if (decision === "Return") {
    // Declined: an empty message sends the Checker's remarks to the Tutor (owner's decision, 2026-12-13).
    const checkerSays = submission?.status === "AwaitingAdmin" && submission?.checkerComments;
    if (!text && !checkerSays) errors.note = `Tell the tutor what to change (at least ${REVIEW_COMMENT_MIN} characters).`;
    else if (text && text.length < REVIEW_COMMENT_MIN) errors.note = `Write at least ${REVIEW_COMMENT_MIN} characters, or leave it empty to send the Checker's remarks.`;
  } else if (decision === "Reassign") {
    if (!checkers.some((c) => c.id === checkerId)) errors.checkerId = "Choose a Content Checker.";
    else if (checkerId === submission?.checkerId) errors.checkerId = "Choose a different Content Checker.";
  } else {
    errors.decision = "Choose a decision.";
  }
  if (text.length > REVIEW_COMMENT_MAX) errors.note = `Keep the note under ${REVIEW_COMMENT_MAX} characters.`;
  return errors;
}

/* ───────────── Tutor upload and course wizards (M3-FE-1, M3-FE-9, M3-FE-10) ───────────── */

export const VIDEO_TYPES = ["video/mp4", "video/webm"];
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024; // D11, lowered to Cloudinary free-plan video limit: <= 100 MB
export const LEVELS = ["Beginner", "Intermediate", "Advanced"];
export const MAX_PRICE_MINOR = 99999;

/** Unsupported formats and files over the limit are rejected (M3-FE-1 invalid case). */
export function validateVideoFile(file) {
  if (!file || !file.name) return { file: "Choose a video file to upload." };
  if (!VIDEO_TYPES.includes(file.type)) return { file: "Unsupported format. Upload an MP4 or WebM video." };
  if (file.size <= 0) return { file: "The file is empty." };
  if (file.size > VIDEO_MAX_BYTES) return { file: "The file is larger than the 100 MB limit." };
  return {};
}

/** Price text ("24.99") to integer cents, or null when invalid. Empty means free. */
export function parsePriceToMinor(text) {
  const value = String(text ?? "").trim();
  if (value === "") return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return null;
  const minor = Math.round(parseFloat(value) * 100);
  return minor <= MAX_PRICE_MINOR ? minor : null;
}

/** Curriculum: at least one section, every section titled and holding at least one titled lesson. */
export function validateCurriculum(sections) {
  if (!Array.isArray(sections) || sections.length === 0) return "Add at least one section.";
  for (const [i, section] of sections.entries()) {
    if (!section.title?.trim()) return `Give section ${i + 1} a title.`;
    if (!section.lessons?.length) return `Add a lesson to “${section.title.trim()}”.`;
    if (section.lessons.some((l) => !l.title?.trim())) return `Every lesson in “${section.title.trim()}” needs a title.`;
  }
  return null;
}

/** Optional attachments on a video: WebVTT subtitles and study notes (M7-FE-4, M4-FE-5). Returns an error message or null. */
export function validateAttachment(kind, file) {
  const name = file?.name?.toLowerCase() ?? "";
  if (kind === "subtitles" && !name.endsWith(".vtt")) return "Unsupported file type. Use a WebVTT (.vtt) file.";
  if (kind === "notes" && ![".pdf", ".txt", ".md"].some((ext) => name.endsWith(ext))) return "Unsupported file type. Use a PDF, TXT or Markdown file.";
  if (file.size > 5 * 1024 * 1024) return "The file is larger than 5 MB.";
  return null;
}

/** Complete-submission rules. Drafts skip this; submitting enforces it. */
export function validateSubmission(input, categoryIds = ["python", "javascript", "java", "cpp", "csharp", "php"], { requireVideos = false } = {}) {
  const errors = {};
  const title = input.title?.trim() ?? "";
  if (title.length < 5) errors.title = "Enter a title of at least 5 characters.";
  else if (title.length > 100) errors.title = "Keep the title under 100 characters.";
  const description = input.description?.trim() ?? "";
  if (description.length < 20) errors.description = "Describe the content in at least 20 characters.";
  else if (description.length > 2000) errors.description = "Keep the description under 2000 characters.";
  if (!categoryIds.includes(input.categoryId)) errors.categoryId = "Choose a supported programming language.";
  if (input.type === "Video") {
    if (!input.file) errors.file = "Upload a video file.";
    if (input.subtitles?.mode === "upload" && !input.subtitles.fileName && !input.subtitles.tracks?.length) errors.subtitles = "Choose a WebVTT (.vtt) subtitle file, or pick another subtitle option.";
  } else {
    if (!LEVELS.includes(input.level)) errors.level = "Choose a level.";
    if (!Number.isInteger(input.priceMinor) || input.priceMinor < 0 || input.priceMinor > MAX_PRICE_MINOR) errors.priceMinor = "Enter a valid price, or leave it empty for a free course.";
    const curriculum = validateCurriculum(input.sections);
    if (curriculum) errors.sections = curriculum;
    else if (requireVideos) {
      const bare = input.sections.flatMap((s) => s.lessons).find((l) => !l.file);
      if (bare) errors.sections = `Upload a video for the lesson “${bare.title.trim()}”.`;
    }
  }
  return errors;
}

/* ───────────── Account recovery, verification and Tutor application (M1-FE-3, M1-FE-6, D4) ───────────── */

export const VERIFICATION_CODE_RE = /^\d{6}$/;

export function validateEmailOnly({ email }) {
  if (!email?.trim()) return { email: "Enter your email address." };
  return isEmail(email) ? {} : { email: "Enter a valid email address." };
}

export function validateVerificationCode(code) {
  return VERIFICATION_CODE_RE.test(String(code ?? "").trim()) ? {} : { code: "Enter the 6-digit code." };
}

export function validateNewPassword({ password, confirm }) {
  const errors = {};
  const issues = passwordIssues(password ?? "");
  if (issues.length) errors.password = `Password needs ${issues.join(", ")}.`;
  if (!confirm) errors.confirm = "Confirm your password.";
  else if (confirm !== password) errors.confirm = "Passwords do not match.";
  return errors;
}

/** Sample link must be a valid https URL when given (no scripts or other schemes). */
export function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Tutor application (D4): bio, programming languages, qualifications and an optional sample link. */
export function validateTutorApplication({ bio, languages, qualifications, sampleUrl }, categoryIds = ["python", "javascript", "java", "cpp", "csharp", "php"]) {
  const errors = {};
  const bioText = bio?.trim() ?? "";
  if (bioText.length < 30) errors.bio = "Tell us about yourself in at least 30 characters.";
  else if (bioText.length > 1000) errors.bio = "Keep your bio under 1000 characters.";
  if (!Array.isArray(languages) || languages.length === 0 || !languages.every((l) => categoryIds.includes(l))) errors.languages = "Choose at least one programming language you teach.";
  const quals = qualifications?.trim() ?? "";
  if (quals.length < 10) errors.qualifications = "Describe your qualifications or experience (at least 10 characters).";
  else if (quals.length > 1000) errors.qualifications = "Keep qualifications under 1000 characters.";
  const link = sampleUrl?.trim() ?? "";
  if (link && !isHttpsUrl(link)) errors.sampleUrl = "Enter a valid link starting with https://.";
  return errors;
}

/* ───────────── Profile, settings and notifications (M2-FE-1…7, M9-FE-6) ───────────── */

export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PICTURE_MAX_BYTES = 1024 * 1024; // working assumption: 1 MB (limit is "configured" in M2-FE-5)
export const NOTIFICATION_CATEGORIES = ["content", "account", "course"];
const PREF_LANGUAGES = ["off", "en", "ur", "hi", "bn", "zh"];

export function validateProfile({ name, headline, bio } = {}) {
  const errors = {};
  const n = name?.trim() ?? "";
  if (n.length < 2) errors.name = "Enter your full name (at least 2 characters).";
  else if (n.length > 80) errors.name = "Keep your name under 80 characters.";
  if ((headline?.trim().length ?? 0) > 100) errors.headline = "Keep your headline under 100 characters.";
  if ((bio?.trim().length ?? 0) > 500) errors.bio = "Keep your bio under 500 characters.";
  return errors;
}

export function validatePicture(file) {
  if (!file?.name) return { picture: "Choose an image." };
  if (!PICTURE_TYPES.includes(file.type)) return { picture: "Unsupported file type. Use a JPEG, PNG or WebP image." };
  if (file.size <= 0) return { picture: "The file is empty." };
  if (file.size > PICTURE_MAX_BYTES) return { picture: "The image is larger than the 1 MB limit." };
  return {};
}

/** Content preferences (M2-FE-3): a supported language and supported programming categories only. */
export function validatePreferences({ language, categories } = {}, categoryIds = ["python", "javascript", "java", "cpp", "csharp", "php"]) {
  const errors = {};
  if (!PREF_LANGUAGES.includes(language)) errors.language = "Choose a supported language.";
  if (!Array.isArray(categories) || !categories.every((c) => categoryIds.includes(c))) errors.categories = "Choose only supported programming languages.";
  return errors;
}

const isBoolMap = (value, keys) => value && typeof value === "object" && Object.keys(value).length === keys.length && keys.every((k) => typeof value[k] === "boolean");

export function validatePrivacy(values) {
  return isBoolMap(values, ["profileVisible", "showLearning"]) ? {} : { form: "Unsupported privacy option." };
}

export function validateNotificationPrefs(values) {
  // email (optional): also send important notifications by email.
  const keys = values && typeof values === "object" && "email" in values ? [...NOTIFICATION_CATEGORIES, "email"] : NOTIFICATION_CATEGORIES;
  return isBoolMap(values, keys) ? {} : { form: "Unsupported notification preference." };
}
