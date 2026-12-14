/**
 * "Recommended for you" from watch history (M4-FE-10, M8-FE-2; owner's request 2026-12-14). Content-based, as SRS §5.1.3
 * describes: the categories and Tutors of what the learner watched recently (newer viewings count more), the courses they
 * enrolled in and the Tutors they follow. Courses already enrolled in or watched are left out. With nothing to go on, the
 * newest courses are shown and `personal` is false.
 */
export function recommendCourses({ courses = [], videos = [], history = [], enrolledIds = [], followed = [], limit = 4 }) {
  const byId = new Map([...courses, ...videos].map((c) => [c.id, c]));
  const enrolled = new Set(enrolledIds);
  const category = new Map();
  const tutor = new Map();
  const add = (map, key, w) => key && map.set(key, (map.get(key) ?? 0) + w);
  history.slice(0, 30).forEach((h, i) => {
    const item = byId.get(h.courseId);
    if (!item) return;
    const w = 1 / (1 + i * 0.15);
    add(category, item.categoryId, w);
    add(tutor, item.tutorId, w / 2);
  });
  for (const id of enrolled) add(category, byId.get(id)?.categoryId, 0.75);
  for (const t of followed) add(tutor, t, 1.5);

  const watched = new Set(history.map((h) => h.courseId));
  const fresh = courses.filter((c) => !enrolled.has(c.id) && !watched.has(c.id));
  const personal = category.size > 0 || tutor.size > 0;
  if (!personal) return { items: fresh.slice(0, limit), personal: false, because: null };
  const score = (c) => (category.get(c.categoryId) ?? 0) + (tutor.get(c.tutorId) ?? 0) + Math.log10((c.views ?? 0) + (c.enrolledCount ?? 0) + 1) * 0.05;
  const ranked = fresh.map((c, i) => ({ c, s: score(c), i })).toSorted((a, b) => b.s - a.s || a.i - b.i);
  const top = [...category].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { items: ranked.slice(0, limit).map((r) => r.c), personal: ranked.some((r) => r.s >= 0.25), because: top };
}

/** "Continue watching": recent lessons and videos not yet finished (under 95% watched, and not marked complete). */
export function continueWatching({ history = [], completedIds = [], limit = 4 }) {
  const done = new Set(completedIds);
  const seen = new Set();
  return history
    .filter((h) => {
      if (seen.has(h.lessonId)) return false;
      seen.add(h.lessonId);
      return !done.has(h.lessonId) && (h.fraction ?? 0) < 0.95;
    })
    .slice(0, limit);
}
