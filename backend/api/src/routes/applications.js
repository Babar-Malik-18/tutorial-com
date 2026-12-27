import { Router } from "express";
import { z } from "zod";
import { TutorApplication, User } from "../models/index.js";
import { ApiError } from "../lib/errors.js";
import { authenticate, requireCsrf, requireRole } from "../lib/auth.js";
import { handler, ok, paginate, parse } from "../lib/http.js";
import { notify, recordActivity } from "../lib/notify.js";
import { CATEGORY_IDS, TUTOR_CRITERIA_IDS } from "../lib/constants.js";

const httpsUrl = (v) => {
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
};
const applyBody = z.object({
  bio: z.string().trim().min(30, "Tell us about yourself in at least 30 characters.").max(1000, "Keep your bio under 1000 characters."),
  languages: z.array(z.enum(CATEGORY_IDS)).min(1, "Choose at least one programming language you teach."),
  qualifications: z.string().trim().min(10, "Describe your qualifications or experience (at least 10 characters).").max(1000, "Keep qualifications under 1000 characters."),
  sampleUrl: z.string().trim().refine((v) => !v || httpsUrl(v), "Enter a valid link starting with https://.").nullish(),
});
const decisionBody = z.object({
  decision: z.enum(["Approve", "Reject"], "Choose a decision."),
  note: z.string().trim().max(1000).optional(),
  criteriaMet: z.array(z.enum(TUTOR_CRITERIA_IDS)).max(TUTOR_CRITERIA_IDS.length).default([]),
});

/** The applicant's view leaves out the Admin's checklist; the Admin's view (admin: true) includes it. */
const view = (a, user, { admin = false } = {}) => ({
  id: String(a._id),
  userId: String(a.userId),
  applicantName: user?.name ?? "",
  email: user?.email ?? "",
  bio: a.bio,
  languages: [...a.languages],
  qualifications: a.qualifications,
  sampleUrl: a.sampleUrl ?? null,
  status: a.status,
  submittedAt: a.createdAt.toISOString(),
  decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
  note: a.note ?? null,
  // accountDeleted: the applicant has since deleted their account, so there is no name to show.
  ...(admin && { criteriaMet: [...(a.criteriaMet ?? [])], accountDeleted: !user }),
});

/** Tutor applications (D4, M1-FE-4): anyone signed in may apply; only an Admin decides. */
export function applicationsRouter({ config }) {
  const router = Router();
  router.use("/tutor-applications", authenticate(config)); // scoped so unknown paths still reach the 404 handler

  router.get(
    "/tutor-applications",
    handler(async (req, res) => {
      const admin = req.user.roles.includes("admin");
      const { items: apps, meta } = await paginate(TutorApplication, admin ? {} : { userId: req.user._id }, { createdAt: -1 }, req.query, { defaultLimit: 500 });
      const users = new Map((await User.find({ _id: { $in: apps.map((a) => a.userId) } })).map((u) => [String(u._id), u]));
      ok(res, { items: apps.map((a) => view(a, users.get(String(a.userId)), { admin })) }, 200, meta);
    }),
  );

  router.post(
    "/tutor-applications",
    requireCsrf,
    handler(async (req, res) => {
      const input = parse(applyBody, req.body);
      if (req.user.roles.includes("tutor")) throw new ApiError(409, "INVALID_STATE", "You are already a Tutor.");
      if (await TutorApplication.exists({ userId: req.user._id, status: "Pending" })) throw new ApiError(409, "INVALID_STATE", "You already have an application waiting for review.");
      const app = await TutorApplication.create({ userId: req.user._id, bio: input.bio, languages: input.languages, qualifications: input.qualifications, sampleUrl: input.sampleUrl || null });
      await recordActivity(req.user._id, "Submitted a Tutor application");
      await notify((await User.find({ roles: "admin" }).select("_id")).map((u) => u._id), { category: "account", title: `New Tutor application from ${req.user.name}`, href: "/admin/applications" });
      ok(res, view(app, req.user), 201);
    }),
  );

  router.post(
    "/tutor-applications/:id/decision",
    requireRole("admin"),
    requireCsrf,
    handler(async (req, res) => {
      const { decision, note = "", criteriaMet } = parse(decisionBody, req.body);
      const met = [...new Set(criteriaMet)];
      // The checklist is optional (owner's request, 2026-12-28): the Admin records the criteria met, any or none, and may approve directly.
      if (decision === "Reject" && note.length < 10) throw new ApiError(400, "VALIDATION_ERROR", "Give the applicant a reason (at least 10 characters).", { note: "Give the applicant a reason (at least 10 characters)." });
      const found = /^[a-f0-9]{24}$/.test(req.params.id)
        ? await TutorApplication.findOneAndUpdate({ _id: req.params.id, status: "Pending" }, { status: decision === "Approve" ? "Approved" : "Rejected", decidedAt: new Date(), note: note || null, criteriaMet: met }, { returnDocument: "after" })
        : null;
      if (!found) {
        const exists = /^[a-f0-9]{24}$/.test(req.params.id) && (await TutorApplication.exists({ _id: req.params.id }));
        throw exists ? new ApiError(409, "INVALID_STATE", "This application has already been decided.") : new ApiError(404, "NOT_FOUND", "The application could not be found.");
      }
      const applicant = await User.findById(found.userId);
      if (decision === "Approve" && applicant) {
        if (!applicant.roles.includes("tutor")) applicant.roles.push("tutor");
        applicant.tutorId ??= `t-${applicant._id}`;
        await applicant.save();
      }
      await notify(found.userId, {
        category: "account",
        title: decision === "Approve" ? "Your Tutor application was approved" : "Your Tutor application was not approved",
        body: decision === "Approve" ? "You can now switch to Tutor mode." : note,
        href: "/become-tutor",
        email: true,
      });
      await recordActivity(found.userId, decision === "Approve" ? "Tutor application approved" : "Tutor application rejected");
      ok(res, view(found, applicant, { admin: true }));
    }),
  );

  /** The Admin may delete any application record (owner's request, 2026-12-28). A Tutor role already granted stays, because the record is only the history of the request. */
  router.delete(
    "/tutor-applications/:id",
    requireRole("admin"),
    requireCsrf,
    handler(async (req, res) => {
      const found = /^[a-f0-9]{24}$/.test(req.params.id) ? await TutorApplication.findByIdAndDelete(req.params.id) : null;
      if (!found) throw new ApiError(404, "NOT_FOUND", "The application could not be found.");
      ok(res, { id: String(found._id), deleted: true });
    }),
  );

  return router;
}
