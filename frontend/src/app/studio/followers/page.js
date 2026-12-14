import { Followers } from "./Followers";

export const metadata = { title: "Followers" };

/** The Tutor's followers (M2-FE-8; owner's request, 2026-12-15): totals, the last 28 days and who follows them. */
export default function FollowersPage() {
  return <Followers />;
}
