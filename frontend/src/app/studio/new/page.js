import { Suspense } from "react";
import { Skeleton } from "@/components/ui/display";
import { SubmissionWizard } from "./SubmissionWizard";

export const metadata = { title: "Create content" };

/** Upload video and course wizards (H01–H09): SRS M3-FE-1, M3-FE-9, M3-FE-10. */
export default function NewContentPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-3xl" />}>
      <SubmissionWizard />
    </Suspense>
  );
}
