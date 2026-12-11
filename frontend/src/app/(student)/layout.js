import { AppShell } from "@/components/layout/AppShell";

/** Student area at "/". Guests may browse the catalogue; learning pages require sign-in. */
export default function StudentLayout({ children }) {
  return <AppShell area="student">{children}</AppShell>;
}
