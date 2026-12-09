import { AppShell } from "@/components/layout/AppShell";
import { RequireRole } from "@/components/layout/RequireRole";

export const metadata = { title: { default: "Admin", template: "%s · Admin · Tutorial.com" } };

export default function AdminLayout({ children }) {
  return (
    <AppShell area="admin">
      <RequireRole roles={["admin"]}>{children}</RequireRole>
    </AppShell>
  );
}
