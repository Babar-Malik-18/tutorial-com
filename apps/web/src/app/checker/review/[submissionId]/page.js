import { api } from "@/lib/api";
import { ContentReview } from "./ContentReview";

export function generateStaticParams() {
  return api.review.listSubmissions().map((s) => ({ submissionId: s.id }));
}

export const metadata = { title: "Content review" };

/** Content review (J03): SRS M3-FE-3, M3-FE-4. Data is read on the client so local review state applies. */
export default async function ContentReviewPage({ params }) {
  const { submissionId } = await params;
  return <ContentReview submissionId={submissionId} />;
}
