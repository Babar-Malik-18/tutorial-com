/**
 * What the Admin checks before approving a Tutor application (D4; the owner's criteria, 2026-12-12). Admin-only: the
 * applicant never sees them. Every one must be confirmed before an approval. Kept in step with backend/api/src/lib/constants.js.
 */
export const TUTOR_CRITERIA = [
  { id: "identity", label: "Real, complete profile: a genuine name and a verified email address." },
  { id: "expertise", label: "The bio and qualifications show real skill in every programming language chosen." },
  { id: "experience", label: "Credible teaching, industry or academic experience." },
  { id: "sample", label: "The sample link (if any) opens, is their own work, and is clear and accurate." },
  { id: "communication", label: "Writes clearly and professionally; suitable for beginners." },
  { id: "conduct", label: "No signs of spam, plagiarism or content that breaks the platform's rules." },
];
export const TUTOR_CRITERIA_IDS = TUTOR_CRITERIA.map((c) => c.id);
