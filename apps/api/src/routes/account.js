import { Router } from "express";
import { z } from "zod";
import {
  Activity,
  AuthToken,
  ChatMessage,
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
} from "../models/index.js";
import { ApiError, badRequest } from "../lib/errors.js";
import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, authenticate, requireCsrf } from "../lib/auth.js";
import { handler, ok, parse } from "../lib/http.js";
import { verifyPassword } from "../lib/security.js";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60_000;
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

  router.delete(
    "/account",
    authenticate(config),
    requireCsrf,
    handler(async (req, res) => {
      const { password } = parse(body, req.body);
      const user = req.user;
      if (user.lockedUntil && user.lockedUntil > new Date()) throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Too many failed attempts. Try again in 15 minutes.");
      if (!(await verifyPassword(password, user.passwordHash))) {
        const updated = await User.findOneAndUpdate({ _id: user._id }, { $inc: { failedLogins: 1 } }, { returnDocument: "after" });
        if (updated && updated.failedLogins >= MAX_FAILED) await User.updateOne({ _id: user._id }, { lockedUntil: new Date(Date.now() + LOCK_MS), failedLogins: 0 });
        throw badRequest("VALIDATION_ERROR", "Fix the highlighted fields.", { password: "That is not your password." });
      }
      if (user.roles.includes("admin") || user.roles.includes("checker")) {
        throw new ApiError(403, "FORBIDDEN", "Staff accounts can't be deleted here. Ask another administrator to remove the account.");
      }
      const kept = await Content.countDocuments({ ownerId: user._id, status: { $nin: DISPOSABLE } });
      if (kept > 0) {
        throw new ApiError(409, "HAS_CONTENT", "You have published or in-review content. Delete your drafts and ask an administrator to remove your published content first, so learners are not left with broken courses.");
      }

      const enrolments = await Enrollment.find({ userId: user._id }).select("courseId").lean();
      if (enrolments.length) await Content.updateMany({ _id: { $in: enrolments.map((e) => e.courseId) }, enrolledCount: { $gt: 0 } }, { $inc: { enrolledCount: -1 } });
      const uploads = await Upload.find({ ownerId: user._id }).select("storageKey").lean();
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
        ViewMark.deleteMany(mine),
        TranslationRun.deleteMany(mine),
        Content.deleteMany({ ownerId: user._id, status: { $in: DISPOSABLE } }),
        Upload.deleteMany({ ownerId: user._id }),
      ]);
      await Promise.all(uploads.map((u) => storage.remove(u.storageKey).catch(() => {})));
      await User.deleteOne({ _id: user._id });

      res.clearCookie(ACCESS_COOKIE);
      res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
      res.clearCookie(CSRF_COOKIE);
      ok(res, { deleted: true });
    }),
  );

  return router;
}
