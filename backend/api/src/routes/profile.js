import { createHash } from "node:crypto";
import { Router } from "express";
import express from "express";
import { z } from "zod";
import { Activity, Content, Notification, User } from "../models/index.js";
import { ApiError, forbidden } from "../lib/errors.js";
import { authenticate, requireCsrf } from "../lib/auth.js";
import { handler, ok, paginate, parse } from "../lib/http.js";
import { recordActivity } from "../lib/notify.js";
import { CATEGORY_IDS, PICTURE_MAX_BYTES, PREF_LANGUAGES } from "../lib/constants.js";

const profileBody = z.object({
  name: z.string().trim().min(2, "Enter your full name (at least 2 characters).").max(80, "Keep your name under 80 characters."),
  headline: z.string().trim().max(100, "Keep your headline under 100 characters.").default(""),
  bio: z.string().trim().max(500, "Keep your bio under 500 characters.").default(""),
});
const pictureBody = z.object({ dataUrl: z.string().max(2_000_000) });
const sections = {
  preferences: z.object({ language: z.enum(PREF_LANGUAGES, "Choose a supported language."), categories: z.array(z.enum(CATEGORY_IDS, "Choose only supported programming languages.")).max(CATEGORY_IDS.length) }).strict(),
  privacy: z.object({ profileVisible: z.boolean(), showLearning: z.boolean() }).strict(),
  // email: also send important notifications by email. Optional, so a client that does not know it keeps the saved choice.
  notifications: z.object({ content: z.boolean(), account: z.boolean(), course: z.boolean(), email: z.boolean().optional() }).strict(),
};
const SECTION_FIELD = { preferences: "preferences", privacy: "privacy", notifications: "notificationPrefs" };
const SECTION_LOG = { preferences: "Updated content preferences", privacy: "Updated privacy settings", notifications: "Updated notification preferences" };

export const profileOf = (u) => ({ headline: u.headline ?? "", bio: u.bio ?? "", picture: u.picture ?? null });
export const settingsOf = (u) => ({
  preferences: { language: u.preferences?.language ?? "en", categories: [...(u.preferences?.categories ?? [])] },
  privacy: { profileVisible: u.privacy?.profileVisible ?? true, showLearning: u.privacy?.showLearning ?? false },
  notifications: { content: u.notificationPrefs?.content ?? true, account: u.notificationPrefs?.account ?? true, course: u.notificationPrefs?.course ?? true, email: u.notificationPrefs?.email ?? true },
});
const notificationOf = (n) => ({ id: String(n._id), category: n.category, title: n.title, body: n.body, href: n.href, createdAt: n.createdAt.toISOString(), readAt: n.readAt ? n.readAt.toISOString() : null });

/**
 * Profile, settings, activity and notifications. Every route acts on the signed-in user only (M2-FE-1…7, M9-FE-3/6),
 * so ownership is enforced by never accepting a user id for these writes.
 */
export function profileRouter({ config }) {
  const router = Router();
  const auth = authenticate(config);
  router.use(["/profile", "/profiles", "/settings", "/activity", "/notifications"], auth); // scoped so unknown paths still reach the 404 handler

  router.get("/profile", (req, res) => ok(res, { name: req.user.name, ...profileOf(req.user) }));

  router.put(
    "/profile",
    requireCsrf,
    handler(async (req, res) => {
      const body = parse(profileBody, req.body);
      Object.assign(req.user, { name: body.name, headline: body.headline, bio: body.bio });
      await req.user.save();
      await recordActivity(req.user._id, "Updated profile");
      ok(res, { name: req.user.name, ...profileOf(req.user) });
    }),
  );

  // Pictures arrive as a data URL (real file storage is unconfigured, TBD-04); this route accepts a larger body than the default.
  router.put(
    "/profile/picture",
    express.json({ limit: "2mb" }),
    requireCsrf,
    handler(async (req, res) => {
      const { dataUrl } = parse(pictureBody, req.body);
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(dataUrl);
      if (!match) throw new ApiError(400, "VALIDATION_ERROR", "Unsupported file type. Use a JPEG, PNG or WebP image.", { picture: "Unsupported file type. Use a JPEG, PNG or WebP image." });
      if (Buffer.from(match[2], "base64").length > PICTURE_MAX_BYTES) throw new ApiError(400, "VALIDATION_ERROR", "The image is larger than the 1 MB limit.", { picture: "The image is larger than the 1 MB limit." });
      req.user.picture = dataUrl;
      await req.user.save();
      await recordActivity(req.user._id, "Changed profile picture");
      ok(res, profileOf(req.user));
    }),
  );

  router.delete(
    "/profile/picture",
    requireCsrf,
    handler(async (req, res) => {
      req.user.picture = null;
      await req.user.save();
      await recordActivity(req.user._id, "Removed profile picture");
      ok(res, profileOf(req.user));
    }),
  );

  /** What another user may see. Private profiles are visible only to their owner (M2-FE-6). */
  router.get(
    "/profiles/:id",
    handler(async (req, res) => {
      const user = /^[a-f0-9]{24}$/.test(req.params.id) ? await User.findById(req.params.id) : null;
      if (!user) throw new ApiError(404, "NOT_FOUND", "Profile not found.");
      const own = String(user._id) === String(req.user._id);
      if (!own && !settingsOf(user).privacy.profileVisible) throw forbidden("This profile is private.");
      ok(res, { id: String(user._id), name: user.name, headline: user.headline, bio: user.bio, picture: user.picture, learning: null });
    }),
  );

  router.get("/settings", (req, res) => ok(res, settingsOf(req.user)));

  router.put(
    "/settings/:section",
    requireCsrf,
    handler(async (req, res) => {
      const schema = sections[req.params.section];
      if (!schema) throw new ApiError(400, "VALIDATION_ERROR", "Unknown settings section.");
      const values = parse(schema, req.body);
      const keep = req.params.section === "notifications" && values.email === undefined ? { email: req.user.notificationPrefs?.email ?? true } : {};
      req.user.set(SECTION_FIELD[req.params.section], { ...values, ...keep });
      await req.user.save();
      await recordActivity(req.user._id, SECTION_LOG[req.params.section]);
      ok(res, settingsOf(req.user));
    }),
  );

  router.get(
    "/activity",
    handler(async (req, res) => {
      const { items, meta } = await paginate(Activity, { userId: req.user._id }, { createdAt: -1 }, req.query, { defaultLimit: 100 });
      ok(res, { items: items.map((a) => ({ id: String(a._id), text: a.text, at: a.createdAt.toISOString() })) }, 200, meta);
    }),
  );

  router.get(
    "/notifications",
    handler(async (req, res) => {
      const { items, meta } = await paginate(Notification, { userId: req.user._id }, { createdAt: -1 }, req.query, { defaultLimit: 100 });
      ok(res, { items: items.map(notificationOf) }, 200, meta);
    }),
  );

  /**
   * A cheap "has anything changed?" that open tabs ask every few seconds, so a new submission reaches the Admin and a new
   * publication reaches everyone within seconds without loading every list again. The marks mean nothing by themselves: a
   * tab only compares them with the ones it had. `work` covers content under review and is for the people who work with it.
   */
  router.get(
    "/notifications/pulse",
    handler(async (req, res) => {
      const [latest, unread, [content]] = await Promise.all([
        Notification.findOne({ userId: req.user._id }).sort({ createdAt: -1, _id: -1 }).select("_id").lean(),
        Notification.countDocuments({ userId: req.user._id, readAt: null }),
        Content.aggregate([
          {
            $group: {
              _id: null,
              live: { $sum: { $cond: [{ $eq: ["$status", "Published"] }, 1, 0] } },
              all: { $sum: 1 },
              decided: { $max: "$decidedAt" },
              removed: { $max: "$removedAt" },
              submitted: { $max: "$submittedAt" },
              assigned: { $max: "$assignedAt" },
              reviewed: { $max: "$reviewedAt" },
            },
          },
        ]),
      ]);
      const { live = 0, all = 0, decided = null, removed = null, submitted = null, assigned = null, reviewed = null } = content ?? {};
      const mark = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
      const staffOrTutor = ["tutor", "checker", "admin"].some((r) => req.user.roles.includes(r));
      ok(res, { latest: latest ? String(latest._id) : null, unread, catalog: mark(live, decided, removed), work: staffOrTutor ? mark(all, submitted, assigned, reviewed, decided, removed) : null });
    }),
  );

  router.post(
    "/notifications/read-all",
    requireCsrf,
    handler(async (req, res) => {
      await Notification.updateMany({ userId: req.user._id, readAt: null }, { readAt: new Date() });
      ok(res);
    }),
  );

  router.post(
    "/notifications/:id/read",
    requireCsrf,
    handler(async (req, res) => {
      if (/^[a-f0-9]{24}$/.test(req.params.id)) await Notification.updateOne({ _id: req.params.id, userId: req.user._id, readAt: null }, { readAt: new Date() });
      ok(res);
    }),
  );

  return router;
}
