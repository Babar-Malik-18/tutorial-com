import { api } from "@/lib/api";
import { RequireRole } from "@/components/layout/RequireRole";
import { CheckoutRoute } from "./CheckoutRoute";

export const metadata = { title: "Checkout" };

/** Real-API builds know no courses at build time, so one placeholder is prerendered; real ids render on demand. */
export function generateStaticParams() {
  const ids = api.catalog.listCourseIds().filter((id) => api.catalog.getCourse(id).priceMinor > 0);
  return (ids.length ? ids : ["_"]).map((courseId) => ({ courseId }));
}

/** Checkout (D04) with success (D05) and failure (D06) states: SRS M10-FE-1, sandbox only. */
export default async function CheckoutPage({ params }) {
  const { courseId } = await params;
  return (
    <RequireRole roles={["student"]}>
      <CheckoutRoute courseId={courseId} />
    </RequireRole>
  );
}
