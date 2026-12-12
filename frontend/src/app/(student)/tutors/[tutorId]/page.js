import { api } from "@/lib/api";
import { TutorProfile } from "@/components/tutor/TutorProfile";

/** Real-API builds know no tutor ids at build time, so one placeholder is prerendered; every real id renders on demand. */
export function generateStaticParams() {
  const ids = api.catalog.listTutorIds();
  return (ids.length ? ids : ["_"]).map((tutorId) => ({ tutorId }));
}

export const metadata = { title: "Tutor" };

/** A Tutor's public profile (G11): who they are, totals, and their published videos and courses. */
export default async function TutorPage({ params }) {
  const { tutorId } = await params;
  return <TutorProfile tutorId={tutorId} />;
}
