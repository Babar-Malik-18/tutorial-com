"use client";

import { useSession } from "@/lib/session/SessionProvider";
import { AppShell } from "./AppShell";
import { RequireRole } from "./RequireRole";

/** Shell for pages every signed-in role shares (profile, settings, notifications): the nav follows the user's active area. */
export function AccountShell({ children }) {
  const { user, activeMode } = useSession();
  const area = activeMode === "tutor" ? "tutor" : user?.roles.includes("admin") ? "admin" : user?.roles.includes("checker") ? "checker" : "student";
  return (
    <AppShell area={area}>
      <RequireRole roles={["student", "tutor", "checker", "admin"]}>{children}</RequireRole>
    </AppShell>
  );
}
