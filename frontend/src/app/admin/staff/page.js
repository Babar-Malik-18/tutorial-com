import { StaffManager } from "./StaffManager";

export const metadata = { title: "Staff" };

/** Staff management for the super admin: Admins and Content Checkers (owner's request, 2026-12-12). */
export default function AdminStaffPage() {
  return <StaffManager />;
}
