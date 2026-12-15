/**
 * What an edit of published content changes (M3-FE-8; owner's request, 2026-12-15). The Checker and the Admin see this list,
 * and an edit that only touches the title, description or thumbnail is a minor edit that goes straight to the Admin.
 * Kept identical to backend/api/src/lib/changes.js.
 */
export const MINOR_FIELDS = ["title", "description", "thumbnail"];

const text = (v) => String(v ?? "").trim();
export const fileKey = (f) => f?.uploadId ?? f?.name ?? null;
// A file that was swapped for another with the same name still shows as a change.
const fileName = (f) => f?.fileName ?? f?.name ?? null;
const replaced = (before, after) => (before && after && fileName(before) === fileName(after) ? `${fileName(after)} (new file)` : (fileName(after) ?? "None"));
const thumbKey = (t) => t?.uploadId ?? t?.url ?? null;
const trackKey = (s) => (s?.tracks ?? []).map((t) => `${t.language}:${t.uploadId ?? t.name ?? ""}`).sort().join("|");
const languages = (s) => (s?.tracks ?? []).map((t) => t.language).filter(Boolean).sort().join(", ") || "None";
const chapterKey = (list) => (list ?? []).map((c) => `${c.at}:${c.title}`).join("|");
const sectionName = (s, i) => text(s?.title) || `Section ${i + 1}`;
const lessonsOf = (sections) => (sections ?? []).flatMap((s, i) => (s?.lessons ?? []).map((l) => ({ ...l, sectionKey: s?.id ?? `#${i}`, where: `${sectionName(s, i)} · ${text(l?.title) || "Untitled lesson"}` })));

/** Each change is { field, label, kind, before, after }; kind is text, category, money or thumbnail. */
export function changesBetween(original, revision) {
  if (!original || !revision) return [];
  const out = [];
  const add = (field, label, before, after, kind = "text") => out.push({ field, label, kind, before: before ?? null, after: after ?? null });
  for (const [field, label] of [["title", "Title"], ["description", "Description"]]) {
    // Shown in full (the title is at most 100 and the description 2000 characters), so no change hides past a cut.
    if (text(original[field]) !== text(revision[field])) add(field, label, text(original[field]), text(revision[field]));
  }
  if ((original.categoryId || null) !== (revision.categoryId || null)) add("categoryId", "Programming language", original.categoryId || null, revision.categoryId || null, "category");
  if (thumbKey(original.thumbnail) !== thumbKey(revision.thumbnail)) add("thumbnail", "Thumbnail", original.thumbnail, revision.thumbnail, "thumbnail");
  if (revision.type === "Video") {
    if (fileKey(original.file) !== fileKey(revision.file)) add("file", "Video file", fileName(original.file), replaced(original.file, revision.file));
    if (trackKey(original.subtitles) !== trackKey(revision.subtitles)) add("subtitles", "Subtitles", languages(original.subtitles), languages(revision.subtitles));
    if (fileKey(original.notes) !== fileKey(revision.notes)) add("notes", "Study notes", fileName(original.notes) ?? "None", replaced(original.notes, revision.notes));
    if (chapterKey(original.chapters) !== chapterKey(revision.chapters)) add("chapters", "Chapters", `${(original.chapters ?? []).length} chapters`, `${(revision.chapters ?? []).length} chapters`);
    return out;
  }
  if ((original.level || null) !== (revision.level || null)) add("level", "Level", original.level || null, revision.level || null);
  if ((original.priceMinor ?? 0) !== (revision.priceMinor ?? 0)) add("priceMinor", "Price", original.priceMinor ?? 0, revision.priceMinor ?? 0, "money");
  const oldSections = new Map((original.sections ?? []).map((s, i) => [s?.id, { s, i }]).filter(([id]) => id));
  (revision.sections ?? []).forEach((s, i) => {
    const was = s?.id ? oldSections.get(s.id) : null;
    if (!was) add("section", "New section", null, sectionName(s, i));
    else if (text(was.s.title) !== text(s.title)) add("section", "Section renamed", sectionName(was.s, was.i), sectionName(s, i));
  });
  const kept = new Set((revision.sections ?? []).map((s) => s?.id).filter(Boolean));
  for (const [id, { s, i }] of oldSections) if (!kept.has(id)) add("section", "Section removed", sectionName(s, i), null);
  const before = lessonsOf(original.sections);
  const after = lessonsOf(revision.sections);
  const oldLessons = new Map(before.filter((l) => l.id).map((l) => [l.id, l]));
  for (const l of after) {
    const was = l.id ? oldLessons.get(l.id) : null;
    if (!was) {
      add("lesson", "New lesson", null, l.where);
      continue;
    }
    if (text(was.title) !== text(l.title)) add("lesson", "Lesson renamed", was.where, l.where);
    if (fileKey(was.file) !== fileKey(l.file)) add("lesson", "Lesson video replaced", `${was.where}: ${fileName(was.file) ?? "no video"}`, `${l.where}: ${replaced(was.file, l.file)}`);
    if (Boolean(was.isFreePreview) !== Boolean(l.isFreePreview)) add("lesson", "Free preview", `${was.where}: ${was.isFreePreview ? "Yes" : "No"}`, `${l.where}: ${l.isFreePreview ? "Yes" : "No"}`);
    if (trackKey(was.subtitles) !== trackKey(l.subtitles)) add("lesson", "Lesson subtitles", `${was.where}: ${languages(was.subtitles)}`, `${l.where}: ${languages(l.subtitles)}`);
    if (chapterKey(was.chapters) !== chapterKey(l.chapters)) add("lesson", "Lesson chapters", `${was.where}: ${(was.chapters ?? []).length} chapters`, `${l.where}: ${(l.chapters ?? []).length} chapters`);
  }
  const keptLessons = new Set(after.map((l) => l.id).filter(Boolean));
  for (const l of before) if (l.id && !keptLessons.has(l.id)) add("lesson", "Lesson removed", l.where, null);
  // A lesson moved to another section, or sections reordered, counts too: compare "section:lesson" in order, and the section order.
  for (const l of after) {
    const was = l.id ? oldLessons.get(l.id) : null;
    if (was && was.sectionKey !== l.sectionKey) add("lesson", "Lesson moved to another section", was.where, l.where);
  }
  const order = (list) => list.filter((l) => l.id && oldLessons.has(l.id) && keptLessons.has(l.id)).map((l) => `${l.sectionKey}:${l.id}`).join("|");
  const sectionOrder = (list) => (list ?? []).map((s) => s?.id).filter((id) => id && oldSections.has(id) && kept.has(id)).join("|");
  if (order(before) !== order(after) || sectionOrder(original.sections) !== sectionOrder(revision.sections)) add("order", "Lesson order", "Previous order", "Lessons or sections were moved");
  return out;
}

/** Only the title, description or thumbnail changed: no Checker is needed, the Admin decides (owner's request, 2026-12-15). */
export const isMinorEdit = (changes) => changes.length > 0 && changes.every((c) => MINOR_FIELDS.includes(c.field));

/**
 * The video of published content cannot change in an edit (owner's decision, 2026-12-15): a video keeps its file, and each
 * existing lesson of a course keeps its video. New lessons bring their own. Returns an error message, or null.
 */
export function lockedVideoError(original, revision) {
  if (!original) return null;
  if (revision.type === "Video") return fileKey(original.file) !== fileKey(revision.file) ? "The video itself can't change in an edit. Change its details, or upload the new video as new content." : null;
  const files = new Map(lessonsOf(original.sections).filter((l) => l.id).map((l) => [l.id, fileKey(l.file)]));
  const changed = lessonsOf(revision.sections).some((l) => l.id && files.has(l.id) && files.get(l.id) !== fileKey(l.file));
  return changed ? "The videos of published lessons can't change in an edit. Change the lesson details, or add a new lesson." : null;
}
