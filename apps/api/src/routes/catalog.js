import { Router } from "express";
import { z } from "zod";
import { Content, User } from "../models/index.js";
import { ApiError } from "../lib/errors.js";
import { handler, ok, pageQuery, parse } from "../lib/http.js";
import { CATEGORY_IDS, CATEGORY_NAMES, LEVELS } from "../lib/constants.js";

/**
 * Public catalogue (M8-FE-1, M8-FE-3, M8-FE-4, M8-FE-6, M5-FE-1): published content only, no sign-in needed.
 * Nothing private leaves here: no owner id, reviewer comments, admin notes or e-mail addresses (NFR-11, NFR-16).
 * Counters (views, enrolments) are real and start at zero. Trending is a provisional ranking of them (BR-14 weights are
 * not approved): views + 3 x enrolments, newest first among equals.
 */
const FETCH_CAP = 2000; // search runs in memory over published items; an indexed text search replaces it if the catalogue outgrows this
const isId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/.test(v);
const trendingScore = (c) => (c.views ?? 0) + 3 * (c.enrolledCount ?? 0);
const when = (c) => (c.publishedAt ?? c.updatedAt)?.toISOString?.() ?? null;
const descriptionStart = (text, n = 160) => (text.length > n ? `${text.slice(0, n).trimEnd()}…` : text);

const searchQuery = z.object({
  q: z.string().trim().max(100, "Keep the search under 100 characters.").default(""),
  category: z.enum(CATEGORY_IDS, "Choose a supported programming language.").optional().or(z.literal("").transform(() => undefined)),
  level: z.enum(LEVELS, "Choose a level.").optional().or(z.literal("").transform(() => undefined)),
  price: z.enum(["free", "paid"], "Choose free or paid.").optional().or(z.literal("").transform(() => undefined)),
  sort: z.enum(["relevance", "most-viewed", "newest"], "Choose a sort order.").default("relevance").or(z.literal("").transform(() => "relevance")),
});

/** Tutors by their tutorId, respecting the privacy setting: a private profile shows the name only (M2-FE-6). */
async function tutorsFor(tutorIds) {
  const users = await User.find({ tutorId: { $in: [...new Set(tutorIds)] }, roles: "tutor" }).select("name headline bio tutorId privacy");
  return new Map(users.map((u) => [u.tutorId, { id: u.tutorId, name: u.name, headline: u.privacy?.profileVisible === false ? "" : u.headline, bio: u.privacy?.profileVisible === false ? "" : u.bio }]));
}
const tutorOf = (tutors, c) => tutors.get(c.tutorId) ?? { id: c.tutorId, name: c.tutorName || "Tutor", headline: "", bio: "" };

const lessonCountOf = (c) => (c.sections ?? []).reduce((n, s) => n + (s.lessons?.length ?? 0), 0);
const durationOf = (c) => (c.sections ?? []).reduce((n, s) => n + (s.lessons ?? []).reduce((m, l) => m + (l.durationSec ?? 0), 0), 0);

const courseSummary = (c, tutors) => ({
  id: String(c._id),
  title: c.title,
  subtitle: descriptionStart(c.description),
  description: c.description,
  categoryId: c.categoryId,
  level: c.level,
  tutorId: c.tutorId,
  tutor: tutorOf(tutors, c),
  priceMinor: c.priceMinor,
  currency: "USD",
  views: c.views ?? 0,
  enrolledCount: c.enrolledCount ?? 0,
  trendingScore: trendingScore(c),
  updatedAt: when(c),
  lessonCount: lessonCountOf(c),
  durationSec: durationOf(c),
  status: "Published",
});
/** What a lesson tells the public: whether it has a video (and which file to request, which is still access-checked), not the file's storage details. */
const lessonView = (l) => ({ id: l.id, title: l.title, durationSec: l.durationSec ?? 0, isFreePreview: Boolean(l.isFreePreview), videoId: l.file?.uploadId ?? null, subtitleTracks: tracksOf(l.subtitles) });
const tracksOf = (subtitles) => (subtitles?.tracks ?? []).map((t) => ({ language: t.language, uploadId: t.uploadId, machineTranslated: Boolean(t.machineTranslated) }));
const courseDetail = (c, tutors) => ({ ...courseSummary(c, tutors), sections: (c.sections ?? []).map((s) => ({ id: s.id, title: s.title, lessons: (s.lessons ?? []).map(lessonView) })) });

const videoSummary = (c, tutors) => ({
  id: String(c._id),
  title: c.title,
  description: c.description,
  categoryId: c.categoryId,
  tutorId: c.tutorId,
  tutor: tutorOf(tutors, c),
  views: c.views ?? 0,
  durationSec: c.durationSec ?? 0,
  videoId: c.file?.uploadId ?? null,
  subtitleTracks: tracksOf(c.subtitles),
  updatedAt: when(c),
  status: "Published",
});

/** Every search term must appear in the title, description or tutor name. Returns a relevance score, or 0 for no match. */
function relevance(terms, c, tutorName) {
  if (!terms.length) return 1;
  let score = 0;
  for (const term of terms) {
    const inTitle = c.title.toLowerCase().includes(term);
    const inTutor = tutorName.toLowerCase().includes(term);
    const inText = (c.description ?? "").toLowerCase().includes(term);
    if (!inTitle && !inTutor && !inText) return 0;
    score += (inTitle ? 3 : 0) + (inTutor ? 2 : 0) + (inText ? 1 : 0);
  }
  return score;
}

const byNewest = (a, b) => (b.publishedAt ?? b.updatedAt) - (a.publishedAt ?? a.updatedAt);
const SORTS = {
  "most-viewed": (a, b) => (b.c.views ?? 0) - (a.c.views ?? 0) || byNewest(a.c, b.c),
  newest: (a, b) => byNewest(a.c, b.c),
};

function rank(rows, sort, hasQuery) {
  if (sort === "relevance") {
    return rows.toSorted((a, b) => (hasQuery ? b.score - a.score : 0) || trendingScore(b.c) - trendingScore(a.c) || byNewest(a.c, b.c));
  }
  return rows.toSorted(SORTS[sort]);
}

async function searchPublished(type, query, req) {
  const input = parse(searchQuery, query);
  const filter = { type, status: "Published" };
  if (input.category) filter.categoryId = input.category;
  if (type === "Course") {
    if (input.level) filter.level = input.level;
    if (input.price) filter.priceMinor = input.price === "free" ? 0 : { $gt: 0 };
  }
  const found = await Content.find(filter).limit(FETCH_CAP);
  const tutors = await tutorsFor(found.map((c) => c.tutorId));
  const terms = input.q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = found.map((c) => ({ c, score: relevance(terms, c, tutorOf(tutors, c).name) })).filter((r) => r.score > 0);
  const ranked = rank(rows, input.sort, terms.length > 0);
  const { page, limit, skip } = pageQuery(req.query, { defaultLimit: 24, maxLimit: 100 });
  return { tutors, items: ranked.slice(skip, skip + limit).map((r) => r.c), meta: { page, limit, total: ranked.length, pages: Math.max(1, Math.ceil(ranked.length / limit)) } };
}

export function catalogRouter() {
  const router = Router();

  router.get("/catalog/categories", (_req, res) => ok(res, { items: CATEGORY_IDS.map((id) => ({ id, name: CATEGORY_NAMES[id] })) }));

  router.get(
    "/catalog/courses",
    handler(async (req, res) => {
      const { items, meta, tutors } = await searchPublished("Course", req.query, req);
      ok(res, { items: items.map((c) => courseSummary(c, tutors)) }, 200, meta);
    }),
  );

  router.get(
    "/catalog/courses/:id",
    handler(async (req, res) => {
      const c = isId(req.params.id) ? await Content.findOne({ _id: req.params.id, type: "Course", status: "Published" }) : null;
      if (!c) throw new ApiError(404, "NOT_FOUND", "That course could not be found.");
      ok(res, courseDetail(c, await tutorsFor([c.tutorId])));
    }),
  );

  router.get(
    "/catalog/videos",
    handler(async (req, res) => {
      const { items, meta, tutors } = await searchPublished("Video", req.query, req);
      ok(res, { items: items.map((c) => videoSummary(c, tutors)) }, 200, meta);
    }),
  );

  router.get(
    "/catalog/tutors/:tutorId",
    handler(async (req, res) => {
      const tutors = await tutorsFor([req.params.tutorId]);
      const tutor = tutors.get(req.params.tutorId);
      if (!tutor) throw new ApiError(404, "NOT_FOUND", "That tutor could not be found.");
      const published = await Content.countDocuments({ tutorId: tutor.id, status: "Published" });
      ok(res, { ...tutor, publishedCount: published });
    }),
  );

  return router;
}
