import mongoose from "mongoose";

const { Schema } = mongoose;

/** Roles: Student, Tutor, Content Checker, Admin (SRS Table 2.1). A Tutor is also a Student. */
export const ROLES = ["student", "tutor", "checker", "admin"];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    roles: { type: [{ type: String, enum: ROLES }], default: ["student"] },
    tutorId: { type: String, default: null },
    emailVerified: { type: Boolean, default: false },
    googleId: { type: String, default: null, index: { unique: true, partialFilterExpression: { googleId: { $type: "string" } } } }, // linked Google account (sign in with Google)
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    suspendedAt: { type: Date, default: null }, // set by an Admin (K07): the account cannot sign in or use the API until reactivated
    suspendReason: { type: String, default: "", maxlength: 300 },
    accountRemovedAt: { type: Date, default: null }, // a Tutor's account removed by an Admin: suspended, content down, may be appealed (lib/accounts.js)
    suspendedBefore: { at: { type: Date, default: null }, reason: { type: String, default: "" } }, // a suspension already in force at the removal; it returns with the account
    warningSuspended: { type: Boolean, default: false }, // suspended automatically at the 4th active warning (Checkers)
    // Staff records: the Admin adds, removes and manages the Content Checkers (owner's decision, 2026-12-13)
    staffRemovedAt: { type: Date, default: null }, // removed from staff: the account is also suspended until restored
    salaryMinor: { type: Number, default: null, min: 0 }, // monthly salary in US cents (D5), visible to Admins only
    sessionVersion: { type: Number, default: 0 }, // raised to end every session at once (sign out everywhere, password change)
    codeQuota: { since: { type: Date, default: null }, count: { type: Number, default: 0 } }, // email-change codes sent in the current hour
    captionQuota: { since: { type: Date, default: null }, count: { type: Number, default: 0 } }, // new caption tracks this viewer caused today
    generateQuota: { since: { type: Date, default: null }, count: { type: Number, default: 0 } }, // automatic-subtitle jobs started today
    // Profile (M2-FE-1/2/5) and settings (M2-FE-3/4/6, M9-FE-6)
    headline: { type: String, default: "", maxlength: 100 },
    bio: { type: String, default: "", maxlength: 500 },
    picture: { type: String, default: null },
    preferences: { language: { type: String, default: "en" }, categories: { type: [String], default: [] } },
    privacy: { profileVisible: { type: Boolean, default: true }, showLearning: { type: Boolean, default: false } },
    notificationPrefs: { content: { type: Boolean, default: true }, account: { type: Boolean, default: true }, course: { type: Boolean, default: true }, email: { type: Boolean, default: true } },
  },
  { timestamps: true },
);

/** Single-use, expiring, hashed verification codes and reset tokens (M1-FE-3, M1-FE-6). */
const authTokenSchema = new Schema(
  {
    type: { type: String, enum: ["verify", "reset", "email", "revert", "password", "appeal"], required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    hash: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    newEmail: { type: String, default: null }, // email change: the address the code was sent to; revert: the address to restore
  },
  { timestamps: true },
);

/** Rotating refresh sessions, stored hashed (M1-FE-2, M1-FE-5). */
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    refreshHash: { type: String, required: true, unique: true },
    // One sign-in and every token that replaced it share a family; sign-out ends the family, so a just-replaced token
    // cannot start a new session after it. graceCount caps the duplicates a replaced token may still renew (routes/auth.js).
    familyId: { type: Schema.Types.ObjectId, default: null, index: true },
    graceCount: { type: Number, default: 0 },
    // Set on every row of a family at sign-out, so a successor saved by a racing renewal can see the sign-in has ended.
    familyEndedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    // Why it ended: "rotated" (replaced by a refresh; presenting it again means theft), or "ended" (sign-out, sign out
    // everywhere, password change or reset). Only reuse of a rotated token triggers the sign-everyone-out response.
    revokedReason: { type: String, enum: ["rotated", "ended", "reuse", null], default: null },
    sessionVersion: { type: Number, default: 0 }, // the user's sessionVersion when it began; a later bump ends it
  },
  { timestamps: true },
);

/** Status vocabulary (DOC-23b). The Checker recommends; the Admin decides (D3). */
export const CONTENT_STATUSES = ["Draft", "Submitted", "WithChecker", "AwaitingAdmin", "Published", "Rejected", "Removed"];

/** A Tutor's video or course and its review state (M3-FE-1…10). */
const contentSchema = new Schema(
  {
    type: { type: String, enum: ["Video", "Course"], required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tutorId: { type: String, required: true },
    tutorName: { type: String, default: "" }, // the Tutor's name when last saved: reviewers see it before the content is public
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "", maxlength: 2000 },
    categoryId: { type: String, default: null },
    level: { type: String, default: null },
    priceMinor: { type: Number, default: 0 },
    sections: { type: Schema.Types.Mixed, default: [] },
    file: { type: Schema.Types.Mixed, default: null },
    thumbnail: { type: Schema.Types.Mixed, default: null }, // { uploadId, mimeType }: the image the Tutor chose or uploaded
    // An edit of published content (M3-FE-8): a copy that goes through review while the original stays live.
    // Publishing it applies its changes to the original (same id, views, likes, comments and enrollments) and deletes the copy.
    revisionOf: { type: Schema.Types.ObjectId, ref: "Content", default: null, index: true },
    // What the edit changes compared with the live version, and whether it is minor (title, description or thumbnail only),
    // which goes straight to the Admin (owner's request, 2026-12-15). Recomputed on every save of the edit.
    changes: { type: [Schema.Types.Mixed], default: [] },
    minorEdit: { type: Boolean, default: false },
    subtitles: { type: Schema.Types.Mixed, default: null },
    notes: { type: Schema.Types.Mixed, default: null },
    durationSec: { type: Number, default: 0 },
    chapters: { type: Schema.Types.Mixed, default: [] }, // [{ at: seconds, title }] on a video; lessons carry their own (owner's request, 2026-12-14)
    // Real counters. They start at zero and are raised by watching and enrolling (M4, M5); nothing is seeded or estimated.
    views: { type: Number, default: 0, min: 0 },
    enrolledCount: { type: Number, default: 0, min: 0 },
    publishedAt: { type: Date, default: null },
    status: { type: String, enum: CONTENT_STATUSES, default: "Draft", index: true },
    submittedAt: { type: Date, default: null },
    preparingSince: { type: Date, default: null }, // its subtitles are being made; the Admin sees it after that (lib/preparation.js)
    checkerId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    recommendation: { type: String, enum: ["Approve", "Reject", null], default: null },
    checkerComments: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    // Review queue (owner's request, 2026-12-15): when it reached the current Checker, the Admin's urgent flag, and the
    // lessons of a course the Checker has ticked as reviewed (by position "section:lesson"; content can't change under review).
    assignedAt: { type: Date, default: null },
    urgent: { type: Boolean, default: false },
    reviewedLessons: { type: [String], default: [] },
    adminNote: { type: String, default: null },
    decidedAt: { type: Date, default: null },
    directDecision: { type: Boolean, default: false }, // the Admin decided without (or against) a Checker's Approve
    previousStatus: { type: String, default: null },
    removedAt: { type: Date, default: null },
    removedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    removalReason: { type: String, default: null },
    removedWithAccount: { type: Boolean, default: false }, // came down with its Tutor's account, and comes back with it
    // Course ratings (owner's request, 2026-12-13): the public average out of 5 and how many learners rated it.
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);
// Public catalog reads (M8): published content by type, category and recency.
contentSchema.index({ status: 1, type: 1, categoryId: 1, publishedAt: -1 });

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    category: { type: String, enum: ["content", "account", "course"], required: true },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    href: { type: String, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const activitySchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true }, text: { type: String, required: true } }, { timestamps: true });

/** Request to become a Tutor (D4, working assumption): the Admin approves and the Tutor role is added beside Student. */
const tutorApplicationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    bio: { type: String, required: true },
    languages: { type: [String], default: [] },
    qualifications: { type: String, required: true },
    sampleUrl: { type: String, default: null },
    status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending" },
    criteriaMet: { type: [String], default: [] }, // the Admin's checklist (TUTOR_CRITERIA); never shown to the applicant
    decidedAt: { type: Date, default: null },
    note: { type: String, default: null },
  },
  { timestamps: true },
);


/** A student's enrollment in a course and their progress (M5-FE-1…3). One per user and course. */
const enrollmentSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Content", required: true },
    enrolledAt: { type: Date, default: Date.now },
    completedLessonIds: { type: [String], default: [] },
    lastLessonId: { type: String, default: null },
  },
  { timestamps: true },
);
enrollmentSchema.index({ userId: 1, courseId: 1 }, { unique: true });

/** Watch history (M4-FE-4): one row per user and lesson, most recent first. viewCountedAt limits a user to one counted view per lesson per 24 h. */
const historySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lessonId: { type: String, required: true },
    courseId: { type: String, required: true },
    lessonTitle: { type: String, required: true },
    courseTitle: { type: String, required: true },
    watchedAt: { type: Date, default: Date.now },
    viewCountedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
historySchema.index({ userId: 1, lessonId: 1 }, { unique: true });
historySchema.index({ userId: 1, watchedAt: -1 });

const likeSchema = new Schema(
  { userId: { type: Schema.Types.ObjectId, ref: "User", required: true }, lessonId: { type: String, required: true }, courseId: { type: String, required: true }, lessonTitle: { type: String, default: "" }, courseTitle: { type: String, default: "" } },
  { timestamps: true },
);
likeSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
likeSchema.index({ lessonId: 1 });

const commentSchema = new Schema(
  {
    lessonId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 },
    // Owner's request (2026-12-14): the Tutor replies to and pins comments; learners like them.
    parentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null, index: true },
    byTutor: { type: Boolean, default: false },
    pinnedAt: { type: Date, default: null },
    likedBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);

/** Playlists (M4-FE-3). "Watch later" is created on first use. */
const playlistSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    items: { type: [{ _id: false, courseId: String, lessonId: String, lessonTitle: String, courseTitle: String, addedAt: { type: Date, default: Date.now } }], default: [] },
  },
  { timestamps: true },
);

/** Platform settings the Admin edits (K12). One document per key. */
const settingSchema = new Schema({ key: { type: String, required: true, unique: true }, value: { type: Schema.Types.Mixed, required: true }, updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null } }, { timestamps: true });

/** A stored video or subtitle file (M3-FE-1, M7-FE-4). The bytes live in the storage provider under storageKey; this row is its metadata and owner. */
const uploadSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    kind: { type: String, enum: ["video", "subtitle", "thumbnail", "notes"], required: true },
    name: { type: String, required: true, maxlength: 200 },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    durationSec: { type: Number, default: 0, min: 0 }, // reported by the Tutor's browser; the API does not decode video
    language: { type: String, default: null },
    translatedFrom: { type: String, default: null }, // set when the track is an AI translation of another track (M7-FE-3)
    sourceUploadId: { type: Schema.Types.ObjectId, default: null }, // the track it was translated from, so a repeat request reuses it
    autoGenerated: { type: Boolean, default: false }, // made from the video's speech by the language service (M7-FE-4)
    generatedFrom: { type: Schema.Types.ObjectId, default: null }, // the video upload it was generated from
    storageKey: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

export const User = mongoose.models.User ?? mongoose.model("User", userSchema);
export const AuthToken = mongoose.models.AuthToken ?? mongoose.model("AuthToken", authTokenSchema);
export const Session = mongoose.models.Session ?? mongoose.model("Session", sessionSchema);
export const TutorApplication = mongoose.models.TutorApplication ?? mongoose.model("TutorApplication", tutorApplicationSchema);
export const Content = mongoose.models.Content ?? mongoose.model("Content", contentSchema);
export const Notification = mongoose.models.Notification ?? mongoose.model("Notification", notificationSchema);
export const Activity = mongoose.models.Activity ?? mongoose.model("Activity", activitySchema);
export const Enrollment = mongoose.models.Enrollment ?? mongoose.model("Enrollment", enrollmentSchema);
/** One question or answer in a student's AskTutor conversation about a lesson (M6-FE-6, M6-FE-7). */
const chatMessageSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    // A lesson chat has courseId and lessonId; a general chat (not about one lesson) has threadId instead.
    courseId: { type: String, default: null },
    lessonId: { type: String, default: null },
    threadId: { type: Schema.Types.ObjectId, default: null },
    role: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, required: true },
    phrase: { type: String, default: null },
    language: { type: String, default: "en" },
    rating: { type: String, enum: ["helpful", "not-helpful", null], default: null },
  },
  { timestamps: true },
);
chatMessageSchema.index({ userId: 1, lessonId: 1, createdAt: 1 });
chatMessageSchema.index({ userId: 1, threadId: 1, createdAt: 1 });
export const ChatMessage = mongoose.models.ChatMessage ?? mongoose.model("ChatMessage", chatMessageSchema);
/** A general AskTutor chat (M6): questions not tied to one lesson, such as what to learn next. Titled from its first question. */
const chatThreadSchema = new Schema({ userId: { type: Schema.Types.ObjectId, required: true }, title: { type: String, required: true, maxlength: 80 } }, { timestamps: true });
chatThreadSchema.index({ userId: 1, updatedAt: -1 });
export const ChatThread = mongoose.models.ChatThread ?? mongoose.model("ChatThread", chatThreadSchema);

/** When a view was last counted for a user and lesson. Kept apart from History so that clearing or pruning history cannot reset the 24-hour window. */
const viewMarkSchema = new Schema({ userId: { type: Schema.Types.ObjectId, required: true }, lessonId: { type: String, required: true }, countedAt: { type: Date, required: true } });
viewMarkSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
/** One counted view (M9-FE-2 analytics): when and of what, never by whom, so the Tutor sees views per day without viewer data. */
const viewEventSchema = new Schema({ contentId: { type: Schema.Types.ObjectId, required: true }, ownerId: { type: Schema.Types.ObjectId, required: true }, at: { type: Date, required: true } });
viewEventSchema.index({ ownerId: 1, at: 1 });
export const ViewEvent = mongoose.models.ViewEvent ?? mongoose.model("ViewEvent", viewEventSchema);
/** How much of a lesson a viewer has watched (0 to 1 of its length, from seconds actually played), for average watch time. */
const watchProgressSchema = new Schema(
  { userId: { type: Schema.Types.ObjectId, required: true }, contentId: { type: Schema.Types.ObjectId, required: true, index: true }, lessonId: { type: String, required: true }, fraction: { type: Number, required: true, min: 0, max: 1 } },
  { timestamps: true },
);
watchProgressSchema.index({ userId: 1, lessonId: 1 }, { unique: true });
export const WatchProgress = mongoose.models.WatchProgress ?? mongoose.model("WatchProgress", watchProgressSchema);
/** One subtitle translation attempt, recorded before the AI is called, so failed attempts count against the daily budget too (M7-FE-3). */
const translationRunSchema = new Schema({ userId: { type: Schema.Types.ObjectId, required: true }, cues: { type: Number, required: true, min: 0 }, createdAt: { type: Date, default: Date.now } });
translationRunSchema.index({ userId: 1, createdAt: -1 });
export const TranslationRun = mongoose.models.TranslationRun ?? mongoose.model("TranslationRun", translationRunSchema);
/** Automatic captions: one machine translation of a published item's reviewed subtitles into another platform language, shared by all viewers. */
const captionSchema = new Schema(
  {
    contentId: { type: Schema.Types.ObjectId, required: true },
    lessonId: { type: String, default: null }, // null for a standalone video
    language: { type: String, required: true },
    sourceUploadId: { type: String, required: true }, // a new reviewed track makes new captions
    sourceLanguage: { type: String, required: true },
    cues: { type: [Schema.Types.Mixed], default: [] }, // empty while no attempt has succeeded
    failures: { type: Number, default: 0 },
    repairs: { type: Number, default: 0 }, // tries to replace lines with broken words
    failedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
captionSchema.index({ contentId: 1, lessonId: 1, language: 1, sourceUploadId: 1 }, { unique: true });
export const Caption = mongoose.models.Caption ?? mongoose.model("Caption", captionSchema);
/** AI calls spent on automatic captions, one record per quota day. */
const captionBudgetSchema = new Schema({ _id: { type: String, required: true }, calls: { type: Number, default: 0 } });
export const CaptionBudget = mongoose.models.CaptionBudget ?? mongoose.model("CaptionBudget", captionBudgetSchema);
export const ViewMark = mongoose.models.ViewMark ?? mongoose.model("ViewMark", viewMarkSchema);
export const History = mongoose.models.History ?? mongoose.model("History", historySchema);
export const Like = mongoose.models.Like ?? mongoose.model("Like", likeSchema);
export const Comment = mongoose.models.Comment ?? mongoose.model("Comment", commentSchema);
export const Playlist = mongoose.models.Playlist ?? mongoose.model("Playlist", playlistSchema);
export const Setting = mongoose.models.Setting ?? mongoose.model("Setting", settingSchema);
export const Upload = mongoose.models.Upload ?? mongoose.model("Upload", uploadSchema);

/** Automatic subtitles from a video's speech (M7-FE-4): queued, then run one at a time by the language service. */
const subtitleJobSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    videoUploadId: { type: Schema.Types.ObjectId, required: true, index: true },
    language: { type: String, default: null }, // requested spoken language; null = detect it
    status: { type: String, enum: ["queued", "running", "done", "failed"], default: "queued", index: true },
    error: { type: String, default: null },
    detectedLanguage: { type: String, default: null },
    cues: { type: Number, default: 0 },
    resultUploadId: { type: Schema.Types.ObjectId, default: null },
    auto: { type: Boolean, default: false }, // started by the platform for published content without subtitles (2026-12-28)
    final: { type: Boolean, default: false }, // failed for a reason that trying again cannot change, such as no speech
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
export const SubtitleJob = mongoose.models.SubtitleJob ?? mongoose.model("SubtitleJob", subtitleJobSchema);

/*
 * Staff governance and content moderation (owner's decisions, 2026-12-13). Every action records who took it and a reason.
 */

/** A Content Checker's request to the Admin for a new password or email (Checkers can't change their own). */
const staffRequestSchema = new Schema(
  {
    fromId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    kind: { type: String, enum: ["password", "email"], required: true },
    message: { type: String, required: true, maxlength: 1000 },
    newEmail: { type: String, default: null },
    status: { type: String, enum: ["Pending", "Done", "Declined"], default: "Pending", index: true },
    response: { type: String, default: null, maxlength: 1000 },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
export const StaffRequest = mongoose.models.StaffRequest ?? mongoose.model("StaffRequest", staffRequestSchema);

/** An Admin's warning to a Content Checker, one point each. `level` records the stage it reached: warning, critical, serious, or suspended at the 4th. */
const warningSchema = new Schema(
  {
    checkerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    adminId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    adminName: { type: String, default: "" },
    level: { type: String, enum: ["warning", "critical", "serious", "suspended"], default: "warning" },
    reason: { type: String, required: true, maxlength: 1000 },
    clearedAt: { type: Date, default: null },
    clearedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    clearReason: { type: String, default: null, maxlength: 1000 },
  },
  { timestamps: true },
);
export const Warning = mongoose.models.Warning ?? mongoose.model("Warning", warningSchema);

export const REPORT_REASONS = ["wrong", "spam", "off-topic", "hateful", "dangerous", "sexual", "copyright", "other"];
/** One learner's report about a published video or course (or one lesson of a course). One per user, content and lesson. */
const reportSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    contentId: { type: Schema.Types.ObjectId, ref: "Content", required: true, index: true },
    lessonId: { type: String, default: null },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    details: { type: String, default: "", maxlength: 500 },
    reviewedAt: { type: Date, default: null }, // set when an Admin allowed or removed the content
  },
  { timestamps: true },
);
reportSchema.index({ userId: 1, contentId: 1, lessonId: 1 }, { unique: true });
export const Report = mongoose.models.Report ?? mongoose.model("Report", reportSchema);

/** The moderation record of one reported item: report counters and the Admin's last action. */
const moderationCaseSchema = new Schema(
  {
    contentId: { type: Schema.Types.ObjectId, ref: "Content", required: true, unique: true },
    total: { type: Number, default: 0, min: 0 }, // every report ever made
    pending: { type: Number, default: 0, min: 0 }, // reports no Admin has acted on yet
    lastReportAt: { type: Date, default: null },
    warned: { type: Number, default: 0, min: 0 }, // times the Tutor was warned about this item
    lastAction: { type: String, enum: ["allowed", "warned", "removed", null], default: null },
    lastActionReason: { type: String, default: null },
    lastActionBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastActionAt: { type: Date, default: null },
    checkerId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true }, // forwarded to this Checker for an opinion
    checkerName: { type: String, default: null },
    forwardedAt: { type: Date, default: null },
    forwardNote: { type: String, default: null, maxlength: 1000 },
    opinion: {
      type: new Schema({ recommendation: { type: String, enum: ["allow", "warn", "remove"] }, note: { type: String, maxlength: 2000 }, at: Date }, { _id: false }),
      default: null,
    },
  },
  { timestamps: true },
);
export const ModerationCase = mongoose.models.ModerationCase ?? mongoose.model("ModerationCase", moderationCaseSchema);

/** A Tutor's appeal against an Admin's removal. At most two per removal; the second only 30 days after the first was rejected. */
const appealSchema = new Schema(
  {
    contentId: { type: Schema.Types.ObjectId, ref: "Content", required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    removedAt: { type: Date, required: true }, // ties the appeal to one removal
    number: { type: Number, enum: [1, 2], required: true },
    message: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ["Pending", "Restored", "Rejected"], default: "Pending", index: true },
    decisionReason: { type: String, default: null, maxlength: 2000 },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
export const Appeal = mongoose.models.Appeal ?? mongoose.model("Appeal", appealSchema);

/** A Tutor's appeal against the removal of their account, under the same rule (owner's request, 2026-12-28). */
const accountAppealSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    removedAt: { type: Date, required: true }, // ties the appeal to one removal
    number: { type: Number, enum: [1, 2], required: true },
    message: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ["Pending", "Restored", "Rejected"], default: "Pending", index: true },
    decisionReason: { type: String, default: null, maxlength: 2000 },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
accountAppealSchema.index({ userId: 1, removedAt: 1, number: 1 }, { unique: true });
export const AccountAppeal = mongoose.models.AccountAppeal ?? mongoose.model("AccountAppeal", accountAppealSchema);

/** A learner's rating (1 to 5) and private comment on a course they finished. The average is public; comments are for the Tutor and Admins. */
const courseReviewSchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: "Content", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, default: "" },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", maxlength: 1000 },
    commentRemovedAt: { type: Date, default: null }, // an Admin deleted the comment; the rating stays
    commentRemovedReason: { type: String, default: null, maxlength: 300 },
  },
  { timestamps: true },
);
courseReviewSchema.index({ userId: 1, courseId: 1 }, { unique: true });
export const CourseReview = mongoose.models.CourseReview ?? mongoose.model("CourseReview", courseReviewSchema);

/** A learner following a Tutor (owner's request, 2026-12-14; replaces the excluded Subscribe). Keyed by the Tutor's public id. */
const followSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tutorId: { type: String, required: true, index: true },
    // The published video or course the learner followed from (follower analytics, owner's request 2026-12-15); null from the profile.
    sourceContentId: { type: String, default: null, index: true },
  },
  { timestamps: true },
);
followSchema.index({ userId: 1, tutorId: 1 }, { unique: true });
export const Follow = mongoose.models.Follow ?? mongoose.model("Follow", followSchema);
