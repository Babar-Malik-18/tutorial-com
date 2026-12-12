import { RequireRole } from "@/components/layout/RequireRole";
import { AskTutorHub } from "./AskTutorHub";

export const metadata = { title: "AskTutor" };

/** AskTutor (E01, E02): general chats and lesson chats, SRS M6-FE-1…9. Own chats only. */
export default function AskTutorPage() {
  return (
    <RequireRole roles={["student"]}>
      <AskTutorHub />
    </RequireRole>
  );
}
