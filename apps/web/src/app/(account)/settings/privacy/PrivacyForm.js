"use client";

import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { Checkbox } from "@/components/ui/Field";
import { Alert } from "@/components/ui/display";
import { SettingsForm } from "../SettingsForm";

const NO_SETTINGS = {};

export function PrivacyForm() {
  const { user } = useSession();
  useStoredValue(api.settings.key(user.id), NO_SETTINGS); // re-render the preview when settings are saved
  const saved = api.settings.get(user.id).privacy;
  const [values, setValues] = useState({ ...saved });
  // The preview applies the saved settings exactly as another signed-in user would see them.
  let preview;
  try {
    preview = { ok: true, profile: api.profiles.getPublic("someone-else", user.id) };
  } catch (e) {
    preview = { ok: false, message: e.message };
  }

  return (
    <>
      <SettingsForm title="Privacy" description="Choose what other users can see about you." onSave={() => api.settings.save(user.id, "privacy", values)}>
        <Checkbox label="Let other users see my profile" checked={values.profileVisible} onChange={(e) => setValues((v) => ({ ...v, profileVisible: e.target.checked }))} />
        <Checkbox label="Show my enrolled-course count on my profile" checked={values.showLearning} disabled={!values.profileVisible} onChange={(e) => setValues((v) => ({ ...v, showLearning: e.target.checked }))} />
      </SettingsForm>
      <Alert tone="info" title="What others see right now (saved settings)" className="mt-4">
        {preview.ok ? (
          <p>
            Name, headline and bio are visible{preview.profile.learning ? `, with ${preview.profile.learning.enrolledCourses} enrolled course(s)` : ", without your learning activity"}.
          </p>
        ) : (
          <p>{preview.message} Other users see nothing.</p>
        )}
      </Alert>
    </>
  );
}
