import { Suspense } from "react";
import { StaffManager } from "./StaffManager";

export const metadata = { title: "Staff" };

/** Staff management for the Admin: the Content Checker accounts (owner's decisions, 2026-12-12 and 2026-12-13). */
export default function AdminStaffPage() {
  return (
    <Suspense>
      <StaffManager />
    </Suspense>
  );
}
