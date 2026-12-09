import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { RequireRole } from "@/components/layout/RequireRole";
import { CheckoutForm } from "./CheckoutForm";

export const metadata = { title: "Checkout" };

export function generateStaticParams() {
  return api.catalog
    .listCourseIds()
    .filter((id) => api.catalog.getCourse(id).priceMinor > 0)
    .map((courseId) => ({ courseId }));
}

/** Checkout (D04) with success (D05) and failure (D06) states: SRS M10-FE-1, sandbox only. */
export default async function CheckoutPage({ params }) {
  const { courseId } = await params;
  const course = api.catalog.getCourse(courseId);
  if (!course || course.priceMinor === 0) notFound();
  const tutor = api.catalog.getTutor(course.tutorId);
  return (
    <RequireRole roles={["student"]}>
      <CheckoutForm course={course} tutorName={tutor.name} />
    </RequireRole>
  );
}
