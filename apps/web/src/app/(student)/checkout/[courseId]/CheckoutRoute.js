"use client";

import { BookX } from "lucide-react";
import { api } from "@/lib/api";
import { useCourse } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { Alert, EmptyState, Skeleton } from "@/components/ui/display";
import { formatPrice } from "@/lib/format";
import { CheckoutForm } from "./CheckoutForm";

/** Resolves the course from the live catalogue; only paid courses have a checkout (D04). */
export function CheckoutRoute({ courseId }) {
  const { course, status, error } = useCourse(courseId);
  if (!course) {
    if (status === "loading") return <Skeleton className="mx-auto h-64 max-w-3xl rounded-card" />;
    if (status === "error") return <Alert tone="danger" title="This course could not be loaded">{error ?? "Check your connection and reload the page."}</Alert>;
    return <EmptyState icon={BookX} title="Course not found" description="This course is not published, or it was removed." action={<Button href="/explore">Explore courses</Button>} />;
  }
  if (course.priceMinor === 0) {
    return <EmptyState icon={BookX} title="This course is free" description="There is nothing to pay for." action={<Button href={`/courses/${course.id}`}>Open the course</Button>} />;
  }
  if (api.payments.available === false) {
    return (
      <div className="mx-auto max-w-3xl">
        <Alert tone="info" title="Card payments are not enabled yet">
          This course costs {formatPrice(course.priceMinor)}, but no payment provider is connected to this platform yet, so a purchase cannot be made and nothing can be charged. Free courses can be enrolled in now.
        </Alert>
        <Button href={`/courses/${course.id}`} variant="secondary" className="mt-4">Back to the course</Button>
      </div>
    );
  }
  const tutor = api.catalog.getTutor(course.tutorId);
  return <CheckoutForm course={course} tutorName={tutor?.name ?? "Tutor"} />;
}
