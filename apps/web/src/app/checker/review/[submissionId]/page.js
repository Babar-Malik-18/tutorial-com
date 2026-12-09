import { api } from "@/lib/api";
import { ContentReview } from "./ContentReview";

export function generateStaticParams() {
  const ids = api.review.listSubmissions().map((s) => ({ submissionId: s.id }));
  // With the real API the submissions are not known at build time; Cache Components needs at least one sample, and real ids render on demand.
  return ids.length ? ids : [{ submissionId: "sample" }];
}

export const metadata = { title: "Content review" };

/** Content review (J03): SRS M3-FE-3, M3-FE-4. Data is read on the client so local review state applies. */
export default async function ContentReviewPage({ params }) {
  const { submissionId } = await params;
  return <ContentReview submissionId={submissionId} />;
}
