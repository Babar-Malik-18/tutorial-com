"use client";

import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { Checkbox } from "@/components/ui/Field";
import { SettingsForm } from "../SettingsForm";

const CATEGORIES = [
  { id: "content", label: "Content status updates", hint: "Submissions, reviews, assignments and publication decisions." },
  { id: "account", label: "Account updates", hint: "For example, the outcome of a Tutor application." },
  { id: "course", label: "Course updates", hint: "For example, enrollment confirmations." },
];

export function NotificationPreferences() {
  const { user } = useSession();
  const [values, setValues] = useState({ ...api.settings.get(user.id).notifications });
  return (
    <SettingsForm title="Notifications" description="Choose which in-app notifications you receive. Email notifications aren't available yet." onSave={() => api.settings.save(user.id, "notifications", values)}>
      {CATEGORIES.map((c) => (
        <div key={c.id}>
          <Checkbox label={c.label} checked={values[c.id]} onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.checked }))} />
          <p className="ml-6 text-caption-md text-muted">{c.hint}</p>
        </div>
      ))}
    </SettingsForm>
  );
}
