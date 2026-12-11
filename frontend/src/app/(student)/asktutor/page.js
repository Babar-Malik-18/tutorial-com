import { RequireRole } from "@/components/layout/RequireRole";
import { ChatHistory } from "./ChatHistory";

export const metadata = { title: "AskTutor chats" };

/** AskTutor chat history (E01, E02): SRS M6-FE-8. Own chats only. */
export default function AskTutorPage() {
  return (
    <RequireRole roles={["student"]}>
      <ChatHistory />
    </RequireRole>
  );
}
