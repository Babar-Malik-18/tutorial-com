import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  AccountAppeal,
  Activity,
  AuthToken,
  Caption,
  ChatMessage,
  ChatThread,
  Comment,
  Content,
  Enrollment,
  History,
  Like,
  Notification,
  Playlist,
  Session,
  TranslationRun,
  TutorApplication,
  Upload,
  User,
  ViewMark,
  WatchProgress,
} from "../models/index.js";
import { ApiError } from "../lib/errors.js";
import { authenticate, clearSessionCookies, requireCsrf } from "../lib/auth.js";
import { handler, ok, parse } from "../lib/http.js";
import { confirmPassword } from "../lib/lockout.js";

const body = z.object({ password: z.string().min(1, "Enter your password to confirm.").max(200) });
/** Content a Tutor can lose with the account. Anything published or in review stays until an Admin removes it. */
const DISPOSABLE = ["Draft", "Rejected", "Removed"];

/**
 * Account deletion (G12; M2-FE-4). The user confirms with their password; the account and the personal data tied to it are
 * deleted for good: sessions, learning progress, likes, comments, playlists, AskTutor chats, notifications, activity, drafts
 * and uploaded files. Staff accounts and Tutors with published or in-review content are refused, with the reason, because
 * deleting them would break review or learners' courses; an Admin handles those.
 */
export function accountRouter({ config, storage }) {
  const router = Router();
  // Password guesses here are limited twice: per user and per time window, and by the shared lockout counter below.
  const perUser = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (req) => String(req.user._id), handler: (_req, res) => res.status(429).json({ success: false, error: { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts. Try again in 15 minutes." } }) });

  router.delete(
    "/account",
    authenticate(config),
    requireCsrf,
    perUser,
    handler(async (req, res) => {
      const { password } = parse(body, req.body);
      const user = req.user;
      await confirmPassword(user, password, "password");
      if (user.roles.includes("admin") || user.roles.includes("checker")) {
        throw new ApiError(403, "FORBIDDEN", "Staff accounts can't be deleted here. An administrator removes Content Checker accounts from the Staff page.");
      }
      const kept = await Content.countDocuments({ ownerId: user._id, status: { $nin: DISPOSABLE } });
      if (kept > 0) {
        throw new ApiError(409, "HAS_CONTENT", "You have published or in-review content. Delete your drafts and ask an administrator to remove your published content first, so learners are not left with broken courses.");
      }

      // Each enrollment lowers its course's counter only if this request is the one that deleted it, so a repeated request cannot
      // lower other Tutors' counts twice.
      for (const e of await Enrollment.find({ userId: user._id }).select("_id courseId").lean()) {
        const { deletedCount } = await Enrollment.deleteOne({ _id: e._id });
        if (deletedCount) await Content.updateOne({ _id: e.courseId, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
      }
      const uploads = await Upload.find({ ownerId: user._id }).select("storageKey").lean();
      const owned = await Content.find({ ownerId: user._id }).select("_id").lean();
      const mine = { userId: user._id };
      await Promise.all([
        Session.deleteMany(mine),
        AuthToken.deleteMany(mine),
        TutorApplication.deleteMany(mine),
        Notification.deleteMany(mine),
        Activity.deleteMany(mine),
        Enrollment.deleteMany(mine),
        History.deleteMany(mine),
        Like.deleteMany(mine),
        Comment.deleteMany(mine),
        Playlist.deleteMany(mine),
        ChatMessage.deleteMany(mine),
        ChatThread.deleteMany(mine),
        ViewMark.deleteMany(mine),
        WatchProgress.deleteMany(mine),
        TranslationRun.deleteMany(mine),
        AccountAppeal.deleteMany(mine),
        // Captions hold a translation of the Tutor's subtitles.
        Caption.deleteMany({ $or: [{ contentId: { $in: owned.map((c) => c._id) } }, { sourceUploadId: { $in: uploads.map((u) => String(u._id)) } }] }),
        Content.deleteMany({ ownerId: user._id, status: { $in: DISPOSABLE } }),
        Upload.deleteMany({ ownerId: user._id }),
      ]);
      await Promise.all(uploads.map((u) => storage.remove(u.storageKey).catch(() => {})));
      await User.deleteOne({ _id: user._id });

      clearSessionCookies(res, config);
      ok(res, { deleted: true });
    }),
  );

  return router;
}
