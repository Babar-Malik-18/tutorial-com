/** Currency: a single display currency, USD, with amounts in integer cents (working assumption D5). */
export const CURRENCY = "USD";

const currencyFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: CURRENCY });

export function formatPrice(amountMinor) {
  if (!amountMinor) return "Free";
  return currencyFormatter.format(amountMinor / 100);
}

/** An amount of money, never "Free": 0 → "$0.00" (salaries, payroll). */
export function formatMoney(amountMinor) {
  return currencyFormatter.format((amountMinor ?? 0) / 100);
}

/** 754 → "12:34"; 4530 → "1:15:30". */
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** 4530 → "1h 15m"; 754 → "12m". */
export function formatDurationLong(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.round((totalSeconds % 3600) / 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const compactFormatter = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function formatCount(n) {
  return compactFormatter.format(n);
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function formatDate(iso) {
  return iso ? dateFormatter.format(new Date(iso)) : "-";
}

export function pluralize(n, word, plural = `${word}s`) {
  return `${n} ${n === 1 ? word : plural}`;
}

/** A shortened count with its word: "1 view", "1.2K views". */
export const countOf = (n, word) => `${formatCount(n ?? 0)} ${n === 1 ? word : `${word}s`}`;

const relativeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const RELATIVE_STEPS = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 days ago", "last week", "just now". Client-only: it reads the clock, so never call it while prerendering. */
export function formatTimeAgo(iso, now = Date.now()) {
  if (!iso) return "";
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(seconds) >= size) return relativeFormatter.format(Math.round(seconds / size), unit);
  }
  return "just now";
}
