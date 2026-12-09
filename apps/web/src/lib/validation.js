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
  if (decision === "Publish") {
    if (submission?.recommendation !== "Approve") errors.decision = "Content can only be published after the Content Checker recommends approval.";
  } else if (decision === "Return") {
    if (text.length < REVIEW_COMMENT_MIN) errors.note = `Tell the tutor what to change (at least ${REVIEW_COMMENT_MIN} characters).`;
  } else if (decision === "Reassign") {
    if (!checkers.some((c) => c.id === checkerId)) errors.checkerId = "Choose a Content Checker.";
    else if (checkerId === submission?.checkerId) errors.checkerId = "Choose a different Content Checker.";
  } else {
    errors.decision = "Choose a decision.";
  }
  if (text.length > REVIEW_COMMENT_MAX) errors.note = `Keep the note under ${REVIEW_COMMENT_MAX} characters.`;
  return errors;
}
