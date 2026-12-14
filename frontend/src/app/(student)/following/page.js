import { RequireRole } from "@/components/layout/RequireRole";
import { Following } from "./Following";

export const metadata = { title: "Following" };

/** Tutors the learner follows and their newest uploads (M2-FE-8; owner's request, 2026-12-15), like a subscriptions feed. */
export default function FollowingPage() {
  return (
    <RequireRole roles={["student"]}>
      <Following />
    </RequireRole>
  );
}
