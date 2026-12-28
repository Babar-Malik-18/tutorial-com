import { Router } from "express";
import { z } from "zod";
import { Content, Upload, User, Follow } from "../models/index.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { randomUUID } from "node:crypto";
import { handler, ok, paginate, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { CATEGORY_IDS, LEVELS, MAX_PRICE_MINOR } from "../lib/constants.js";
import { changesBetween, isMinorEdit, lockedVideoError } from "../lib/changes.js";
import { deleteByAdmin, deletionDates } from "../lib/deletion.js";
import { isPreparing, readyForAdmin } from "../lib/preparation.js";
import { CHECKER_LIMIT, checkerWork, lessonCount, noWork, reviewWeight, workView } from "../lib/staff.js";

const REVIEW_COMMENT_MIN = 10;
const REVIEW_COMMENT_MAX = 2000;
const isId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
const iso = (d) => (d ? d.toISOString() : null);

export const submissionOf = (c) => ({
  id: String(c._id),
  type: c.type,
  tutorId: c.tutorId,
  tutorName: c.tutorName ?? "",
  title: c.title,
  description: c.description,
  categoryId: c.categoryId,
  level: c.level,
  priceMinor: c.priceMinor,
  sections: c.sections ?? [],
  file: c.file ?? null,
  thumbnail: c.thumbnail ?? null,
  revisionOf: c.revisionOf ? String(c.revisionOf) : null,
  changes: c.revisionOf ? (c.changes ?? []) : [],
  minorEdit: Boolean(c.revisionOf && c.minorEdit),
  subtitles: c.subtitles ?? { mode: "none", fileName: null },
  notes: c.notes ?? null,
  durationSec: c.durationSec,
  chapters: c.chapters ?? [],
  status: c.status,
  submittedAt: iso(c.submittedAt),
  preparing: isPreparing(c),
  checkerId: c.checkerId ? String(c.checkerId) : null,
  recommendation: c.recommendation ?? null,
  checkerComments: c.checkerComments ?? null,
  reviewedAt: iso(c.reviewedAt),
  adminNote: c.adminNote ?? null,
  decidedAt: iso(c.decidedAt),
  directDecision: Boolean(c.directDecision),
  previousStatus: c.previousStatus ?? null,
  removedAt: iso(c.removedAt),
  removalReason: c.removalReason ?? null,
  removedByAdmin: Boolean(c.removedBy && String(c.removedBy) !== String(c.ownerId)),
  rating: c.type === "Course" ? { average: c.ratingAverage ?? 0, count: c.ratingCount ?? 0 } : null,
  assignedAt: iso(c.assignedAt),
  urgent: Boolean(c.urgent),
  reviewedLessons: c.reviewedLessons ?? [],
  // "4/9 lessons reviewed" for the Admin (owner's request, 2026-12-15); only for a course with a Checker.
  reviewProgress: c.type === "Course" && c.checkerId ? { reviewed: (c.reviewedLessons ?? []).length, total: lessonKeys(c).length } : null,
});

/** Each lesson of a course by its position, "section:lesson". Under review the content cannot change, so positions are stable. */
export const lessonKeys = (c) => (c.sections ?? []).flatMap((s, i) => (s?.lessons ?? []).map((_l, j) => `${i}:${j}`));

/** Chapters inside a video or lesson (owner's request, 2026-12-14): at most 50, sorted, each a start second and a short title. */
export const cleanChapters = (list, lengthSec = 0) => {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map((c) => ({ at: Math.max(0, Math.floor(Number(c?.at) || 0)), title: String(c?.title ?? "").trim().slice(0, 80) }))
    .filter((c) => c.title && (!lengthSec || c.at < lengthSec) && !seen.has(c.at) && seen.add(c.at))
    .sort((a, b) => a.at - b.at)
    .slice(0, 50);
};

/** Gives every section and lesson an id and the fields the catalog shows. Only ids the server already issued for this content (`known`)
 * are kept; any other id is replaced, so a client can never claim an id that belongs to another course's lesson. */
export const withStableIds = (sections = [], known = new Set()) =>
  sections.map((s) => ({
    id: known.has(s.id) ? s.id : `s-${randomUUID()}`,
    title: String(s.title ?? "").trim(),
    lessons: (s.lessons ?? []).map((l) => ({ id: known.has(l.id) ? l.id : `l-${randomUUID()}`, title: String(l.title ?? "").trim(), durationSec: l.file?.durationSec ?? (Number(l.durationSec) || 0), isFreePreview: Boolean(l.isFreePreview), file: l.file ?? null, subtitles: l.subtitles?.tracks?.length ? { tracks: l.subtitles.tracks } : null, chapters: cleanChapters(l.chapters, l.file?.durationSec ?? (Number(l.durationSec) || 0)) })),
  }));

const contentBody = z.object({
  type: z.enum(["Video", "Course"]),
  title: z.string().trim().min(1, "Give the content a title before saving.").max(100, "Keep the title under 100 characters."),
  description: z.string().trim().max(2000, "Keep the description under 2000 characters.").default(""),
  categoryId: z.string().nullish(),
  level: z.string().nullish(),
  priceMinor: z.number().int().min(0).max(MAX_PRICE_MINOR).default(0),
  sections: z.array(z.any()).max(100).default([]),
  file: z.object({ name: z.string(), sizeBytes: z.number().optional(), mimeType: z.string().optional(), uploadId: z.string().optional(), storage: z.string().optional() }).passthrough().nullish(),
  thumbnail: z.object({ uploadId: z.string() }).passthrough().nullish(),
  subtitles: z.object({ mode: z.enum(["none", "auto", "upload"]), fileName: z.string().max(200).nullish(), tracks: z.array(z.object({ uploadId: z.string() }).passthrough()).max(5).optional() }).nullish(),
  notes: z.object({ fileName: z.string().max(200).nullish(), uploadId: z.string().nullish() }).passthrough().nullish(),
  chapters: z.array(z.object({ at: z.number().min(0), title: z.string().max(200) })).max(50, "Keep it to 50 chapters.").default([]),
  submit: z.boolean().default(false),
});

/** What a revision may change; everything else (id, counters, enrollments, likes, comments) stays with the original. */
const REVISED_FIELDS = ["title", "description", "categoryId", "level", "priceMinor", "sections", "file", "thumbnail", "subtitles", "notes", "durationSec", "chapters"];

const idsOf = (sections = []) => new Set(sections.flatMap((s) => [s?.id, ...(s?.lessons ?? []).map((l) => l?.id)]).filter(Boolean));

/** The stored description of an upload. Built from the upload record, never from what the client sent. */
const fileOf = (u) => ({ uploadId: String(u._id), name: u.name, mimeType: u.mimeType, sizeBytes: u.sizeBytes, durationSec: u.durationSec, storage: "local" });

/** Returns the caller's own uploaded video for an id, null when no id was sent, and throws when the id is not theirs. */
async function ownVideo(user, uploadId, field) {
  if (uploadId === undefined || uploadId === null || uploadId === "") return null;
  const found = isId(uploadId) ? await Upload.findOne({ _id: uploadId, ownerId: user._id, kind: "video" }) : null;
  if (!found) throw new ApiError(400, "VALIDATION_ERROR", "That video upload could not be found. Upload it again.", { [field]: "That video upload could not be found. Upload it again." });
  return fileOf(found);
}

/** The caller's own thumbnail image for an id, or null when none was sent. */
async function ownThumbnail(user, uploadId) {
  if (uploadId === undefined || uploadId === null || uploadId === "") return null;
  const found = isId(uploadId) ? await Upload.findOne({ _id: uploadId, ownerId: user._id, kind: "thumbnail" }) : null;
  const message = "That thumbnail could not be found. Choose or upload it again.";
  if (!found) throw new ApiError(400, "VALIDATION_ERROR", message, { thumbnail: message });
  return { uploadId: String(found._id), mimeType: found.mimeType };
}

/** The caller's own study-notes file (M4-FE-5), or null when none was attached. */
async function ownNotes(user, uploadId) {
  if (uploadId === undefined || uploadId === null || uploadId === "") return null;
  const found = isId(uploadId) ? await Upload.findOne({ _id: uploadId, ownerId: user._id, kind: "notes" }) : null;
  const message = "That notes file could not be found. Upload it again.";
  if (!found) throw new ApiError(400, "VALIDATION_ERROR", message, { notes: message });
  return { uploadId: String(found._id), fileName: found.name, mimeType: found.mimeType, sizeBytes: found.sizeBytes };
}

/** The caller's own subtitle uploads, as tracks. The language comes from the upload record, and each language appears once. */
async function ownTracks(user, tracks, field) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  const out = [];
  for (const t of tracks.slice(0, 5)) {
    const found = isId(t?.uploadId) ? await Upload.findOne({ _id: t.uploadId, ownerId: user._id, kind: "subtitle" }) : null;
    const message = "That subtitle upload could not be used. Upload the file again.";
    if (!found || out.some((o) => o.language === found.language)) throw new ApiError(400, "VALIDATION_ERROR", message, { [field]: message });
    out.push({ language: found.language, uploadId: String(found._id), name: found.name, machineTranslated: Boolean(found.translatedFrom), autoGenerated: Boolean(found.autoGenerated) });
  }
  return out;
}

/** A draft may be incomplete; submitting needs complete, valid metadata (M3-FE-1, M3-FE-9, M3-FE-10). */
function submissionErrors(input) {
  const errors = {};
  if (input.title.length < 5) errors.title = "Enter a title of at least 5 characters.";
  if (input.description.length < 20) errors.description = "Describe the content in at least 20 characters.";
  if (!CATEGORY_IDS.includes(input.categoryId)) errors.categoryId = "Choose a supported programming language.";
  if (input.type === "Video") {
    if (!input.file?.uploadId) errors.file = "Upload a video file.";
    if (input.subtitles?.mode === "upload" && !input.subtitles.tracks?.length) errors.subtitles = "Upload at least one WebVTT (.vtt) subtitle file, or pick another subtitle option.";
  } else {
    if (!LEVELS.includes(input.level)) errors.level = "Choose a level.";
    const sections = input.sections;
    if (!sections.length) errors.sections = "Add at least one section.";
    else {
      for (const [i, s] of sections.entries()) {
        if (!s?.title?.trim()) { errors.sections = `Give section ${i + 1} a title.`; break; }
        if (!s.lessons?.length) { errors.sections = `Add a lesson to “${s.title.trim()}”.`; break; }
        if (s.lessons.some((l) => !l?.title?.trim())) { errors.sections = `Every lesson in “${s.title.trim()}” needs a title.`; break; }
        const bare = s.lessons.find((l) => !l.file?.uploadId);
        if (bare) { errors.sections = `Upload a video for the lesson “${bare.title.trim()}”.`; break; }
      }
    }
  }
  return errors;
}

const reviewBody = z.object({
  recommendation: z.enum(["Approve", "Reject"], "Choose a recommendation."),
  comments: z.string().trim().min(REVIEW_COMMENT_MIN, `Write at least ${REVIEW_COMMENT_MIN} characters explaining your recommendation.`).max(REVIEW_COMMENT_MAX, `Keep comments under ${REVIEW_COMMENT_MAX} characters.`),
});
const decisionBody = z.object({
  decision: z.enum(["Publish", "Return", "Reassign"], "Choose a decision."),
  note: z.string().trim().max(REVIEW_COMMENT_MAX, `Keep the note under ${REVIEW_COMMENT_MAX} characters.`).optional(),
  checkerId: z.string().optional(),
  // The version the Admin looked at (its submittedAt). If the Tutor withdrew and resubmitted meanwhile, the decision is refused.
  submittedAt: z.string().optional(),
});
const removeBody = z.object({ reason: z.string().trim().max(REVIEW_COMMENT_MAX).optional() }).default({});

/**
 * Content management and the review workflow (M3-FE-1…10).
 * Draft → Submitted → WithChecker → AwaitingAdmin → Published | Rejected ("Returned"); Removed.
 * The Checker recommends and the Admin decides. Since 2026-12-12 (the owner's decision, revising D3) the Admin may also
 * publish or return content directly, without a Checker review or against a Checker's recommendation; such decisions are
 * marked `directDecision` and recorded in the activity log.
 * Ownership and role are enforced here, never by the front end (NFR-13).
 */
const DECIDABLE = ["Submitted", "WithChecker", "AwaitingAdmin"];

/** After a publish, in the background: subtitles for videos that have none, then the other caption languages. */
function captionsFor(req) {
  req.app.locals.subtitleWorker?.kickPublished();
  req.app.locals.captions?.kick();
}

/**
 * A Checker can take this item only if its weight fits under the limit (owner's decisions, 2026-12-13 and 2026-12-15): a video
 * takes 1, a course one per lesson up to the whole limit. `item` itself is left out of the count when it is being reassigned.
 */
async function ensureRoom(checker, item) {
  if (checker.suspendedAt) throw new ApiError(409, "CHECKER_UNAVAILABLE", `${checker.name} is not available. Choose another Content Checker.`, { checkerId: `${checker.name} is not available.` });
  const work = (await checkerWork([checker._id], { exclude: item._id })).get(String(checker._id)) ?? noWork;
  const need = reviewWeight(item);
  if (work.load + need <= CHECKER_LIMIT) return;
  const what = item.type === "Course" ? `This course has ${lessonCount(item)} lessons and needs ${need} of ${CHECKER_LIMIT}` : "This video needs 1";
  const busy = work.courses > 0 && work.load >= CHECKER_LIMIT ? `${checker.name} is reviewing a course` : `${checker.name} is using ${work.load} of ${CHECKER_LIMIT}`;
  throw new ApiError(409, "CHECKER_FULL", `${busy}. ${what}. Choose another Content Checker, or wait until a review comes back.`, { checkerId: `${busy} (${work.load}/${CHECKER_LIMIT}).` });
}

/** A Checker who was still reviewing is told to stop, and one who had recommended hears what the Admin decided. */
async function tellChecker(c, stage, decision) {
  if (!c.checkerId) return;
  if (stage === "WithChecker") {
    const body = decision === "Reassign" ? "The administrator gave this review to another Content Checker." : "The administrator decided on this content directly.";
    await notify(c.checkerId, { category: "content", title: `Review no longer needed: ${c.title}`, body, href: "/checker/queue" });
  } else if (stage === "AwaitingAdmin" && c.recommendation && decision !== "Reassign") {
    await notify(c.checkerId, { category: "content", title: `“${c.title}” was ${decision === "Publish" ? "published" : "returned to the Tutor"}`, body: `You recommended ${c.recommendation === "Approve" ? "approval" : "rejection"}.`, href: "/checker/history" });
  }
}

/** One line about an item, so a notification says what it is: "Beginner course, 3 lessons" or "Video". */
const kindOf = (c) => {
  if (c.type === "Video") return "Video";
  const lessons = lessonKeys(c).length;
  return `${c.level ? `${c.level} course` : "Course"}, ${lessons} ${lessons === 1 ? "lesson" : "lessons"}`;
};
const publicHref = (c) => (c.type === "Course" ? `/courses/${c._id}` : `/videos/${c._id}`);

/** Tells the Tutor and the Admins that a submission has arrived. `prepared`: its subtitles were made first (lib/preparation.js). */
export async function announceSubmission(c, { prepared = false } = {}) {
  await notify(c.ownerId, { category: "content", title: `“${c.title}” was submitted for review`, body: `${prepared ? "Its subtitles are ready and an administrator has it now. " : ""}You will be told as soon as there is a decision.`, href: "/studio/content" });
  const admins = (await User.find({ roles: "admin" }).select("_id")).map((u) => u._id);
  await notify(admins, { category: "content", title: c.minorEdit ? `Minor edit waiting for your decision: ${c.title}` : c.revisionOf ? `Edit awaiting forwarding: ${c.title}` : `New submission awaiting forwarding: ${c.title}`, body: `${kindOf(c)}, from ${c.tutorName}.`, href: "/admin/approvals" });
}

export function contentRouter({ config, storage, preparation, logger }) {
  const router = Router();
  router.use(["/content", "/reviews"], authenticate(config)); // scoped so unknown paths still reach the 404 handler
  const tutorOnly = requireRole("tutor");
  const adminOnly = requireRole("admin");
  const checkerOnly = requireRole("checker");
  const adminIds = async () => (await User.find({ roles: "admin" }).select("_id")).map((u) => u._id);

  async function load(id) {
    const found = isId(id) ? await Content.findById(id) : null;
    if (!found) throw new ApiError(404, "NOT_FOUND", "The content could not be found.");
    return found;
  }
  const isOwner = (user, c) => String(c.ownerId) === String(user._id);
  const canSee = (user, c) => user.roles.includes("admin") || isOwner(user, c) || (user.roles.includes("checker") && String(c.checkerId) === String(user._id));

  router.get(
    "/content",
    handler(async (req, res) => {
      const { user } = req;
      const or = [{ ownerId: user._id }];
      if (user.roles.includes("checker")) or.push({ checkerId: user._id });
      const filter = user.roles.includes("admin") ? readyForAdmin() : { $or: or };
      const { items, meta } = await paginate(Content, filter, { updatedAt: -1 }, req.query, { defaultLimit: 500 });
      const dates = await deletionDates(items); // when removed content is deleted for good
      ok(res, { items: items.map((c) => ({ ...submissionOf(c), deletesAt: iso(dates.get(String(c._id))) })) }, 200, meta);
    }),
  );

  router.get(
    "/content/:id",
    handler(async (req, res) => {
      const c = await load(req.params.id);
      if (!canSee(req.user, c)) throw forbidden();
      ok(res, submissionOf(c));
    }),
  );

  /** Create (no :id) or edit. Only the owner may edit, and only drafts and returned content. Published content is edited
   * through a revision (POST /content/:id/revise), which goes back to review (M3-FE-8, the owner's decision). */
  async function save(req, res, existing) {
    const input = parse(contentBody, req.body);
    if (existing && (!isOwner(req.user, existing) || !["Draft", "Rejected"].includes(existing.status))) {
      throw forbidden(existing.status === "Published" ? "Use Edit on published content: your changes go to review while it stays live." : "Only your own drafts and returned content can be edited.");
    }
    // Files are tied to the Tutor's own uploads (M3-FE-1, M3-FE-4); what is stored comes from the upload record.
    input.file = input.type === "Video" && input.file ? await ownVideo(req.user, input.file.uploadId, "file") : null;
    input.thumbnail = await ownThumbnail(req.user, input.thumbnail?.uploadId);
    input.notes = input.type === "Video" ? await ownNotes(req.user, input.notes?.uploadId) : null;
    if (input.subtitles?.mode === "auto") {
      throw new ApiError(400, "VALIDATION_ERROR", "Automatic subtitles are not available yet: no language service is configured. Upload WebVTT files instead.", { subtitles: "Automatic subtitles are not available yet. Upload WebVTT files instead." });
    }
    if (input.type === "Video") {
      const tracks = await ownTracks(req.user, input.subtitles?.tracks, "subtitles");
      input.subtitles = { mode: tracks.length || input.subtitles?.mode === "upload" ? "upload" : "none", fileName: null, tracks };
    }
    if (input.type === "Course") {
      input.sections = withStableIds(
        await Promise.all(
          input.sections.filter((s) => s && typeof s === "object").map(async (s) => ({ ...s, lessons: await Promise.all((Array.isArray(s?.lessons) ? s.lessons : []).map(async (l) => ({ ...l, file: await ownVideo(req.user, l?.file?.uploadId, "sections"), subtitles: { tracks: await ownTracks(req.user, l?.subtitles?.tracks, "sections") } }))) })),
        ),
        existing ? idsOf(existing.sections) : new Set(),
      );
    }
    if (input.submit) {
      const errors = submissionErrors(input);
      if (Object.keys(errors).length) throw new ApiError(400, "VALIDATION_ERROR", "Fix the highlighted fields before submitting.", errors);
    }
    // An edit of published content (M3-FE-8): the video stays, and the list of changes goes to the reviewers (owner's decisions, 2026-12-15).
    const original = existing?.revisionOf ? await Content.findById(existing.revisionOf) : null;
    if (existing?.revisionOf && original?.status !== "Published") throw new ApiError(409, "INVALID_STATE", "The published version of this content was removed, so these changes can no longer be applied.");
    const locked = lockedVideoError(original, input);
    if (locked) throw new ApiError(400, "VALIDATION_ERROR", locked, { [input.type === "Video" ? "file" : "sections"]: locked });
    const changes = original ? changesBetween(original.toObject(), input) : [];
    if (original && input.submit && !changes.length) throw new ApiError(400, "VALIDATION_ERROR", "Nothing has changed yet. Make a change before submitting.");
    const minor = Boolean(original && isMinorEdit(changes));
    const c = existing ?? new Content({ type: input.type, ownerId: req.user._id, tutorId: req.user.tutorId ?? `t-${req.user._id}` });
    // The write only lands on the state checked above: a save racing with another save, a submit or a withdraw gets a 409,
    // so a version an Admin is deciding on can never be overwritten from a stale read (M3-FE-8, security review).
    if (existing) c.$where = { status: existing.status, updatedAt: existing.updatedAt };
    c.tutorName = req.user.name;
    if (existing && existing.type !== input.type) throw new ApiError(400, "VALIDATION_ERROR", "The content type cannot change.");
    const isCourse = input.type === "Course";
    c.set({
      title: input.title,
      description: input.description,
      categoryId: input.categoryId ?? null,
      level: isCourse ? (input.level ?? null) : null,
      priceMinor: isCourse ? input.priceMinor : 0,
      sections: isCourse ? input.sections : [],
      file: isCourse ? null : (input.file ?? null),
      thumbnail: input.thumbnail,
      subtitles: isCourse ? null : (input.subtitles ?? { mode: "none", fileName: null, tracks: [] }),
      notes: isCourse ? null : (input.notes ?? null),
      chapters: isCourse ? [] : cleanChapters(input.chapters, input.file?.durationSec ?? 0),
      durationSec: isCourse ? 0 : (input.file?.durationSec ?? 0), // measured in the Tutor's browser when the file was chosen; no server-side video processing
      // A minor edit needs no Checker: it waits for the Admin's decision straight away.
      status: input.submit ? (minor ? "AwaitingAdmin" : "Submitted") : "Draft",
      submittedAt: input.submit ? new Date() : null,
      preparingSince: null,
      changes,
      minorEdit: minor,
      // a revised item starts a fresh review: earlier recommendation and feedback are cleared
      checkerId: null, recommendation: null, checkerComments: null, reviewedAt: null, adminNote: null, decidedAt: null, assignedAt: null, urgent: false, reviewedLessons: [],
    });
    if (c.status === "Submitted" && preparation.needed(c)) c.preparingSince = new Date();
    try {
      await c.save();
    } catch (err) {
      if (err?.name === "DocumentNotFoundError") throw new ApiError(409, "INVALID_STATE", "This content changed while you were saving. Open it again and retry.");
      throw err;
    }
    if (input.submit) {
      if (c.preparingSince) preparation.start(c);
      else await announceSubmission(c);
      await recordActivity(req.user._id, `Submitted “${c.title}” for review`);
    }
    ok(res, submissionOf(c), existing ? 200 : 201);
  }

  router.post("/content", tutorOnly, requireCsrf, handler((req, res) => save(req, res, null)));
  router.put("/content/:id", tutorOnly, requireCsrf, handler(async (req, res) => save(req, res, await load(req.params.id))));

  /**
   * Edit published content (M3-FE-8): returns the open revision, or starts one as an editable Draft copy. The published
   * version stays live while the revision goes through the normal review; the Admin's Publish applies it.
   */
  router.post(
    "/content/:id/revise",
    tutorOnly,
    requireCsrf,
    handler(async (req, res) => {
      const original = await load(req.params.id);
      if (!isOwner(req.user, original)) throw forbidden("You can only edit your own content.");
      if (original.status !== "Published" || original.revisionOf) throw new ApiError(409, "INVALID_STATE", "Only published content is edited this way. Drafts and returned content can be edited directly.");
      const open = await Content.findOne({ revisionOf: original._id, status: { $ne: "Removed" } });
      if (open) return ok(res, submissionOf(open));
      const copy = await Content.create({
        ...Object.fromEntries(REVISED_FIELDS.map((k) => [k, original[k]])),
        type: original.type,
        ownerId: original.ownerId,
        tutorId: original.tutorId,
        tutorName: req.user.name,
        status: "Draft",
        revisionOf: original._id,
      });
      ok(res, submissionOf(copy), 201);
    }),
  );

  /**
   * The Tutor withdraws an edit that is still under review (owner's request, 2026-12-15): it goes back to a Draft they can keep
   * editing or delete. The live version is untouched; a Checker who had it is told the review is no longer needed.
   */
  router.post(
    "/content/:id/withdraw",
    tutorOnly,
    requireCsrf,
    handler(async (req, res) => {
      const c = await load(req.params.id);
      if (!isOwner(req.user, c)) throw forbidden("You can only withdraw your own changes.");
      if (!c.revisionOf || !DECIDABLE.includes(c.status)) throw new ApiError(409, "INVALID_STATE", "Only changes to published content that are still under review can be withdrawn.");
      // Once a Checker has recommended, the review stands: withdrawing must not erase it before the Admin decides.
      if (c.recommendation) throw new ApiError(409, "INVALID_STATE", "A Content Checker has already reviewed these changes. Wait for the administrator's decision.");
      const stage = c.status;
      const updated = await Content.findOneAndUpdate(
        { _id: c._id, status: stage, recommendation: null },
        { status: "Draft", submittedAt: null, preparingSince: null, checkerId: null, recommendation: null, checkerComments: null, reviewedAt: null, assignedAt: null, urgent: false, reviewedLessons: [], adminNote: null, decidedAt: null, directDecision: false },
        { returnDocument: "after" },
      );
      if (!updated) throw new ApiError(409, "INVALID_STATE", "The review of these changes has just finished. Refresh to see the result.");
      if (stage === "WithChecker" && c.checkerId) await notify(c.checkerId, { category: "content", title: `Review no longer needed: ${c.title}`, body: "The Tutor withdrew these changes.", href: "/checker/queue" });
      await recordActivity(req.user._id, `Withdrew changes to “${c.title}” from review`);
      ok(res, submissionOf(updated));
    }),
  );

  /** Tutors delete their own drafts. Other removals (M3-FE-6) are recorded: a Tutor removes own draft/returned/published content;
   * an Admin removes any content and must give a reason. Content under review cannot be removed by its Tutor. */
  router.delete(
    "/content/:id",
    requireCsrf,
    handler(async (req, res) => {
      const c = await load(req.params.id);
      const admin = req.user.roles.includes("admin");
      const owner = req.user.roles.includes("tutor") && isOwner(req.user, c);
      if (!admin && !owner) throw forbidden("You can only remove your own content.");
      if (c.status === "Removed") throw new ApiError(404, "NOT_FOUND", "The content could not be found.");
      if (!admin) {
        if (c.status === "Draft") {
          await c.deleteOne();
          return ok(res);
        }
        if (!["Rejected", "Published"].includes(c.status)) throw new ApiError(409, "INVALID_STATE", "Content under review cannot be removed. Wait for the decision first.");
      }
      const { reason = "" } = parse(removeBody, req.body);
      if (admin && reason.length < 10) throw new ApiError(400, "VALIDATION_ERROR", "Record a reason for the removal (at least 10 characters).", { reason: "Record a reason (at least 10 characters)." });
      Object.assign(c, { preparingSince: null, previousStatus: c.status, status: "Removed", removedAt: new Date(), removedBy: req.user._id, removalReason: reason || null });
      await c.save();
      if (admin && !isOwner(req.user, c)) await notify(c.ownerId, { category: "content", title: `“${c.title}” was removed by an administrator`, body: `${reason} You can appeal from Content within 30 days. After that it is deleted for good.`, href: "/studio/content", email: true });
      await recordActivity(req.user._id, `Removed content “${c.title}”`);
      ok(res);
    }),
  );

  /** An Admin deletes removed content for good, with its files (owner's request, 2026-12-28). It can't be undone. */
  router.delete(
    "/content/:id/permanent",
    adminOnly,
    requireCsrf,
    handler(async (req, res) => {
      const c = await load(req.params.id);
      await deleteByAdmin(c, { storage, logger });
      await recordActivity(req.user._id, `Deleted “${c.title}” for good`);
      ok(res);
    }),
  );

  router.get(
    "/reviews/checkers",
    adminOnly,
    handler(async (_req, res) => {
      const checkers = await User.find({ roles: "checker", staffRemovedAt: null }).sort({ name: 1 });
      const work = await checkerWork(checkers.map((u) => u._id));
      ok(res, {
        limit: CHECKER_LIMIT,
        items: checkers.map((u) => {
          const w = workView(work.get(String(u._id)));
          return { id: String(u._id), name: u.name, ...w, available: !u.suspendedAt && w.load < CHECKER_LIMIT };
        }),
      });
    }),
  );

  /** Admin forwards a submission to a Content Checker (M3-FE-2). Forwarding is manual. */
  router.post(
    "/reviews/:id/assign",
    adminOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { checkerId } = parse(z.object({ checkerId: z.string() }), req.body);
      const c = await load(req.params.id);
      if (c.status !== "Submitted") throw new ApiError(409, "INVALID_STATE", "Only newly submitted content can be forwarded.");
      const checker = isId(checkerId) ? await User.findOne({ _id: checkerId, roles: "checker", staffRemovedAt: null }) : null;
      if (!checker) throw new ApiError(400, "VALIDATION_ERROR", "Choose a Content Checker.");
      await ensureRoom(checker, c);
      Object.assign(c, { status: "WithChecker", checkerId: checker._id, assignedAt: new Date(), reviewedLessons: [] });
      await c.save();
      await notify(c.ownerId, { category: "content", title: `“${c.title}” is now with a Content Checker`, href: "/studio/content" });
      await notify(checker._id, { category: "content", title: `New content assigned to you: ${c.title}`, body: `${kindOf(c)}, from ${c.tutorName}.`, href: `/checker/review/${c._id}`, email: true });
      await recordActivity(req.user._id, `Forwarded “${c.title}” to ${checker.name}`);
      ok(res, submissionOf(c));
    }),
  );

  /**
   * Course review progress (owner's request, 2026-12-15): the assigned Checker ticks each lesson as they review it, and the
   * Admin sees "4/9 lessons reviewed". Ticks are kept only while the course is with that Checker.
   */
  router.put(
    "/reviews/:id/lessons",
    checkerOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { lesson, reviewed } = parse(z.object({ lesson: z.string().max(20), reviewed: z.boolean() }), req.body);
      const c = await load(req.params.id);
      if (String(c.checkerId) !== String(req.user._id)) throw forbidden("Only the assigned Content Checker can review this submission.");
      if (c.status !== "WithChecker" || c.type !== "Course") throw new ApiError(409, "INVALID_STATE", "Only a course waiting for your review has lessons to tick.");
      if (!lessonKeys(c).includes(lesson)) throw new ApiError(400, "VALIDATION_ERROR", "That lesson is not part of this course.");
      const updated = await Content.findOneAndUpdate(
        { _id: c._id, status: "WithChecker", checkerId: req.user._id },
        reviewed ? { $addToSet: { reviewedLessons: lesson } } : { $pull: { reviewedLessons: lesson } },
        { returnDocument: "after" },
      );
      if (!updated) throw new ApiError(409, "INVALID_STATE", "This submission is no longer waiting for your review.");
      ok(res, submissionOf(updated));
    }),
  );

  /** The Admin marks a submission urgent (owner's request, 2026-12-15): it goes to the top of the Admin's and the Checker's queues. */
  router.put(
    "/reviews/:id/urgent",
    adminOnly,
    requireCsrf,
    handler(async (req, res) => {
      const { urgent } = parse(z.object({ urgent: z.boolean() }), req.body);
      const c = await load(req.params.id);
      if (!DECIDABLE.includes(c.status)) throw new ApiError(409, "INVALID_STATE", "Only content still under review can be marked urgent.");
      c.urgent = urgent;
      await c.save();
      if (urgent && c.status === "WithChecker" && c.checkerId) await notify(c.checkerId, { category: "content", title: `Urgent review: ${c.title}`, body: "The administrator asked for this review first.", href: `/checker/review/${c._id}` });
      await recordActivity(req.user._id, `${urgent ? "Marked" : "Unmarked"} “${c.title}” as urgent`);
      ok(res, submissionOf(c));
    }),
  );

  /** The assigned Checker records a recommendation and comments, returning it to the Admin (M3-FE-3, M3-FE-4). */
  router.post(
    "/reviews/:id/recommendation",
    checkerOnly,
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(reviewBody, req.body);
      const c = await load(req.params.id);
      if (String(c.checkerId) !== String(req.user._id)) throw forbidden("Only the assigned Content Checker can review this submission.");
      // Conditional update so a recommendation cannot be recorded twice by concurrent requests.
      const updated = await Content.findOneAndUpdate(
        { _id: c._id, status: "WithChecker", checkerId: req.user._id },
        { status: "AwaitingAdmin", recommendation: input.recommendation, checkerComments: input.comments, reviewedAt: new Date() },
        { returnDocument: "after" },
      );
      if (!updated) throw new ApiError(409, "INVALID_STATE", "This submission is no longer waiting for your review.");
      await notify(await adminIds(), { category: "content", title: `Review recommendation received: ${c.title}`, body: `${req.user.name} recommends ${input.recommendation === "Approve" ? "approval" : "rejection"}.`, href: "/admin/approvals" });
      await recordActivity(req.user._id, `Reviewed “${c.title}”: recommended ${input.recommendation === "Approve" ? "approval" : "rejection"}`);
      ok(res, submissionOf(updated));
    }),
  );

  /**
   * Admin decision (M3-FE-5; D3 as revised 2026-12-12): Publish, Return with a note, or Reassign to another Checker. The Admin
   * may decide at any review stage: after the Checker's recommendation, or directly while it waits for or is with a Checker.
   */
  router.post(
    "/reviews/:id/decision",
    adminOnly,
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(decisionBody, req.body);
      const c = await load(req.params.id);
      if (!DECIDABLE.includes(c.status)) throw new ApiError(409, "INVALID_STATE", "This content is not waiting for a decision.");
      if (input.submittedAt && input.submittedAt !== iso(c.submittedAt)) throw new ApiError(409, "INVALID_STATE", "The Tutor changed this submission after you opened it. Open it again to see the latest version.");
      const stage = c.status;
      const version = c.submittedAt; // every update below is bound to the version that was checked here
      // Published without an Approve from a Checker: allowed for the Admin, and recorded as a direct decision.
      const direct = stage !== "AwaitingAdmin" || (input.decision === "Publish" && c.recommendation !== "Approve");
      const note = input.note ?? "";
      const now = new Date();
      let patch;
      if (input.decision === "Publish") {
        const original = c.revisionOf ? await Content.findById(c.revisionOf) : null;
        // An edit is never published on its own: without its live original it can only be returned.
        if (c.revisionOf && original?.status !== "Published") throw new ApiError(409, "INVALID_STATE", "The published version of this content was removed, so these changes can't be published. Decline them instead.");
        if (original) {
          // An approved edit: claim the revision once, apply it to the live original, and drop the copy.
          const claimed = await Content.findOneAndDelete({ _id: c._id, status: stage, submittedAt: version });
          if (!claimed) throw new ApiError(409, "INVALID_STATE", "This content is not waiting for a decision.");
          original.set({ ...Object.fromEntries(REVISED_FIELDS.map((k) => [k, claimed[k]])), ...(original.type === "Course" ? { sections: withStableIds(claimed.sections, idsOf(claimed.sections)) } : {}), adminNote: note || null, decidedAt: now, directDecision: direct });
          await original.save();
          await notify(c.ownerId, { category: "content", title: `Your changes to “${original.title}” were published`, body: "They are live now.", href: publicHref(original), email: true });
          await recordActivity(req.user._id, `Published changes to “${original.title}”${direct ? " (direct decision)" : ""}`);
          await tellChecker(c, stage, "Publish");
          captionsFor(req); // the changed version may have other subtitles, or none
          return ok(res, submissionOf(original));
        }
        // Lessons get stable ids when a course is published, so links and later progress never depend on position.
        patch = { status: "Published", urgent: false, adminNote: note || null, decidedAt: now, publishedAt: now, directDecision: direct, ...(c.type === "Course" ? { sections: withStableIds(c.sections, idsOf(c.sections)) } : {}) };
      } else if (input.decision === "Return") {
        // Declined (owner's decision, 2026-12-13): the Checker's remarks are sent to the Tutor as the reason, unless the
        // Admin writes their own message. Without a Checker review the Admin must write one.
        const checkerSays = stage === "AwaitingAdmin" && c.checkerComments ? c.checkerComments : "";
        if (note.length < REVIEW_COMMENT_MIN && !checkerSays) throw new ApiError(400, "VALIDATION_ERROR", `Tell the tutor what to change (at least ${REVIEW_COMMENT_MIN} characters).`, { note: `Tell the tutor what to change (at least ${REVIEW_COMMENT_MIN} characters).` });
        if (note && note.length < REVIEW_COMMENT_MIN) throw new ApiError(400, "VALIDATION_ERROR", `Write at least ${REVIEW_COMMENT_MIN} characters, or leave it empty to send the Checker's remarks.`, { note: `Write at least ${REVIEW_COMMENT_MIN} characters, or leave it empty to send the Checker's remarks.` });
        patch = { status: "Rejected", urgent: false, reviewedLessons: [], adminNote: note || checkerSays, decidedAt: now, directDecision: direct };
      } else {
        const next = isId(input.checkerId) ? await User.findOne({ _id: input.checkerId, roles: "checker", staffRemovedAt: null }) : null;
        if (!next) throw new ApiError(400, "VALIDATION_ERROR", "Choose a Content Checker.", { checkerId: "Choose a Content Checker." });
        // The same Checker may be asked again (owner's decision, 2026-12-15), for example after the Tutor's changes.
        await ensureRoom(next, c);
        patch = { status: "WithChecker", checkerId: next._id, assignedAt: now, reviewedLessons: [], recommendation: null, checkerComments: null, reviewedAt: null, directDecision: false };
      }
      const updated = await Content.findOneAndUpdate({ _id: c._id, status: stage, submittedAt: version }, patch, { returnDocument: "after" });
      if (!updated) throw new ApiError(409, "INVALID_STATE", "This content is not waiting for a decision.");
      if (input.decision !== "Reassign") {
        await recordActivity(req.user._id, `${input.decision === "Publish" ? "Published" : "Returned"} “${c.title}”${direct ? " (direct decision)" : ""}`);
        await tellChecker(c, stage, input.decision);
      } else if (String(c.checkerId) !== String(updated.checkerId)) {
        await tellChecker(c, stage, "Reassign");
      }
      if (input.decision === "Publish") {
        captionsFor(req);
        await notify(c.ownerId, { category: "content", title: `“${c.title}” was published`, body: "It is live now, and learners can find it.", href: publicHref(c), email: true });
        // Followers hear about new content from the Tutors they follow (owner's request, 2026-12-14).
        const followers = (await Follow.find({ tutorId: c.tutorId }).select("userId")).map((f) => f.userId).filter((id) => String(id) !== String(c.ownerId));
        if (followers.length) await notify(followers, { category: "content", title: `${c.tutorName || "A Tutor you follow"} published “${c.title}”`, body: `${kindOf(c)}.`, href: publicHref(c) });
      }
      if (input.decision === "Return") await notify(c.ownerId, { category: "content", title: `“${c.title}” was declined`, body: updated.adminNote, href: "/studio/content", email: true });
      if (input.decision === "Reassign") await notify(updated.checkerId, { category: "content", title: `New content assigned to you: ${c.title}`, body: `${kindOf(c)}, from ${c.tutorName}.`, href: `/checker/review/${c._id}`, email: true });
      ok(res, submissionOf(updated));
    }),
  );

  return router;
}
