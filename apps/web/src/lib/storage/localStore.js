/**
 * Tiny reactive wrapper around localStorage, used by the mock adapters only.
 * Snapshots are cached per raw string so React receives stable references.
 */
const listeners = new Set();
const cache = new Map();

export function readKey(key, fallback) {
  if (typeof window === "undefined") return fallback;
  let raw = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return fallback;
  }
  const cached = cache.get(key);
  if (cached && cached.raw === raw && cached.fallback === fallback) return cached.value;
  let value = fallback;
  if (raw !== null) {
    try {
      value = JSON.parse(raw);
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value, fallback });
  return value;
}

export function writeKey(key, value) {
  if (typeof window === "undefined") return;
  if (value === null || value === undefined) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, JSON.stringify(value));
  listeners.forEach((listener) => listener());
}

export function subscribe(listener) {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
