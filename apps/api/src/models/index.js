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

export const User = mongoose.models.User ?? mongoose.model("User", userSchema);
export const AuthToken = mongoose.models.AuthToken ?? mongoose.model("AuthToken", authTokenSchema);
export const Session = mongoose.models.Session ?? mongoose.model("Session", sessionSchema);
