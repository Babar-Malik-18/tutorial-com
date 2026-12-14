/**
 * Chapters inside a video or lesson (M3-FE-12, owner's request 2026-12-14): the Tutor writes one per line as "m:ss Title"
 * (or "h:mm:ss Title"); the player marks them on the seek bar. At most 50, sorted, one per start time.
 */
export const CHAPTER_MAX = 50;
const LINE = /^\s*(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\s*[-–—:]?\s*(.+?)\s*$/;

/** Seconds as "m:ss" or "h:mm:ss". */
export function formatStamp(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Parses the Tutor's text. Returns { chapters, errors } where errors name the lines that could not be read. */
export function parseChapters(text, lengthSec = 0) {
  const chapters = [];
  const errors = [];
  const seen = new Set();
  String(text ?? "")
    .split(/\r?\n/)
    .forEach((raw, i) => {
      if (!raw.trim()) return;
      const m = LINE.exec(raw);
      if (!m) return errors.push(`Line ${i + 1}: write it as “1:30 Title”.`);
      const at = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      const title = m[4].slice(0, 80);
      if (lengthSec && at >= lengthSec) return errors.push(`Line ${i + 1}: ${formatStamp(at)} is past the end of the video.`);
      if (seen.has(at)) return errors.push(`Line ${i + 1}: another chapter already starts at ${formatStamp(at)}.`);
      seen.add(at);
      chapters.push({ at, title });
    });
  if (chapters.length > CHAPTER_MAX) errors.push(`Keep it to ${CHAPTER_MAX} chapters.`);
  return { chapters: chapters.toSorted((a, b) => a.at - b.at).slice(0, CHAPTER_MAX), errors };
}

/** The chapters as the Tutor's editable text. */
export const chaptersToText = (chapters = []) => chapters.map((c) => `${formatStamp(c.at)} ${c.title}`).join("\n");

/** The chapter playing at `time`, or null before the first one. */
export function chapterAt(chapters = [], time = 0) {
  let found = null;
  for (const c of chapters) if (c.at <= time) found = c;
  return found;
}
