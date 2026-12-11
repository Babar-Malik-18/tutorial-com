import { AppShell } from "@/components/layout/AppShell";
import { RequireRole } from "@/components/layout/RequireRole";

export const metadata = { title: { default: "Tutor Studio", template: "%s · Tutor Studio · Tutorial.com" } };

export default function StudioLayout({ children }) {
  return (
    <AppShell area="tutor">
      <RequireRole roles={["tutor"]}>{children}</RequireRole>
    </AppShell>
  );
}
