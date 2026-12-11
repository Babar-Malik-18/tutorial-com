"use client";

import { api } from "@/lib/api";

/** Shows the change-password form only when the active adapter supports it (the real API); the demo mode checks no passwords. */
export function PasswordSection({ form }) {
  return api.auth.changePassword ? form : null;
}
