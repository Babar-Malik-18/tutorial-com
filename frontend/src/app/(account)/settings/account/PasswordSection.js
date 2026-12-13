"use client";

import { api } from "@/lib/api";
import { useSession } from "@/lib/session/SessionProvider";
import { isManagedStaff } from "@/lib/governance";
import { StaffRequestsSection } from "./StaffRequestsSection";

/**
 * The change-password form, when the adapter supports it. Admins and Content Checkers can't change their own password or
 * email (owner's decision, 2026-12-13): they get requests to the super admin instead.
 */
export function PasswordSection({ form }) {
  const { user } = useSession();
  if (isManagedStaff(user)) return <StaffRequestsSection />;
  return api.auth.changePassword ? form : null;
}
