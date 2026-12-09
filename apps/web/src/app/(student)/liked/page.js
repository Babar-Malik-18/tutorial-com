import { RequireRole } from "@/components/layout/RequireRole";
import { LikedVideos } from "./LikedVideos";

export const metadata = { title: "Liked videos" };

/** Liked videos (C12): a filtered view of the viewer's own likes, SRS M4-FE-2. */
export default function LikedPage() {
  return (
    <RequireRole roles={["student"]}>
      <LikedVideos />
    </RequireRole>
  );
}
