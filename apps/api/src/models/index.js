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
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    // Profile (M2-FE-1/2/5) and settings (M2-FE-3/4/6, M9-FE-6)
    headline: { type: String, default: "", maxlength: 100 },
    bio: { type: String, default: "", maxlength: 500 },
    picture: { type: String, default: null },
    preferences: { language: { type: String, default: "en" }, categories: { type: [String], default: [] } },
    privacy: { profileVisible: { type: Boolean, default: true }, showLearning: { type: Boolean, default: false } },
    notificationPrefs: { content: { type: Boolean, default: true }, account: { type: Boolean, default: true }, course: { type: Boolean, default: true } },
  },
  { timestamps: true },
);

/** Single-use, expiring, hashed verification codes and reset tokens (M1-FE-3, M1-FE-6). */
const authTokenSchema = new Schema(
  {
    type: { type: String, enum: ["verify", "reset"], required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    hash: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

/** Rotating refresh sessions, stored hashed (M1-FE-2, M1-FE-5). */
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    refreshHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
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
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "", maxlength: 2000 },
    categoryId: { type: String, default: null },
    level: { type: String, default: null },
    priceMinor: { type: Number, default: 0 },
    sections: { type: Schema.Types.Mixed, default: [] },
    file: { type: Schema.Types.Mixed, default: null },
    subtitles: { type: Schema.Types.Mixed, default: null },
    notes: { type: Schema.Types.Mixed, default: null },
    durationSec: { type: Number, default: 0 },
    status: { type: String, enum: CONTENT_STATUSES, default: "Draft", index: true },
    submittedAt: { type: Date, default: null },
    checkerId: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    recommendation: { type: String, enum: ["Approve", "Reject", null], default: null },
    checkerComments: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    adminNote: { type: String, default: null },
    decidedAt: { type: Date, default: null },
    previousStatus: { type: String, default: null },
    removedAt: { type: Date, default: null },
    removedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    removalReason: { type: String, default: null },
  },
  { timestamps: true },
);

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
    decidedAt: { type: Date, default: null },
    note: { type: String, default: null },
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
