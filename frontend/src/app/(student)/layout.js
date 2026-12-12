import { AppShell } from "@/components/layout/AppShell";

/** Student area at "/". Guests may browse the catalog; learning pages require sign-in. */
export default function StudentLayout({ children }) {
  return <AppShell area="student">{children}</AppShell>;
}
