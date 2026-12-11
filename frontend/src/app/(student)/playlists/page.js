import { RequireRole } from "@/components/layout/RequireRole";
import { Playlists } from "./Playlists";

export const metadata = { title: "Playlists" };

/** Saved videos and playlists (G02, G10): SRS M4-FE-3. Own playlists only. */
export default function PlaylistsPage() {
  return (
    <RequireRole roles={["student"]}>
      <Playlists />
    </RequireRole>
  );
}
