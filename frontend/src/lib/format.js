/** Currency: a single display currency, USD, with amounts in integer cents (working assumption D5). */
export const CURRENCY = "USD";

const currencyFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: CURRENCY });

export function formatPrice(amountMinor) {
  if (!amountMinor) return "Free";
  return currencyFormatter.format(amountMinor / 100);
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
