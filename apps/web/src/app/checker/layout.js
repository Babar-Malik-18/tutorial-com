import { AppShell } from "@/components/layout/AppShell";
import { RequireRole } from "@/components/layout/RequireRole";

export const metadata = { title: { default: "Content Checker", template: "%s · Content Checker · Tutorial.com" } };

export default function CheckerLayout({ children }) {
  return (
    <AppShell area="checker">
      <RequireRole roles={["checker"]}>{children}</RequireRole>
    </AppShell>
  );
}
