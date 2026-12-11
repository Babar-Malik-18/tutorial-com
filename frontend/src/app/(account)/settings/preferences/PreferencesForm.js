"use client";

import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { Checkbox, SelectField } from "@/components/ui/Field";
import { SettingsForm } from "../SettingsForm";

export function PreferencesForm() {
  const { user } = useSession();
  const saved = api.settings.get(user.id).preferences;
  const [values, setValues] = useState({ language: saved.language, categories: [...saved.categories] });
  const languages = api.subtitles.listLanguages();
  const toggle = (id) => setValues((v) => ({ ...v, categories: v.categories.includes(id) ? v.categories.filter((c) => c !== id) : [...v.categories, id] }));

  return (
    <SettingsForm title="Preferences" description="These apply to subtitles and AskTutor. The interface is English only." onSave={() => api.settings.save(user.id, "preferences", values)}>
      <SelectField
        label="Preferred language"
        value={values.language}
        onChange={(e) => setValues((v) => ({ ...v, language: e.target.value }))}
        options={[...languages.map((l) => ({ value: l.code, label: l.label })), { value: "off", label: "Subtitles off" }]}
        hint="Used for subtitles while you watch."
      />
      <fieldset>
        <legend className="mb-1.5 text-body-md font-medium text-ink">Programming languages you&apos;re interested in</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {api.catalog.listCategories().map((c) => (
            <Checkbox key={c.id} label={c.name} checked={values.categories.includes(c.id)} onChange={() => toggle(c.id)} />
          ))}
        </div>
      </fieldset>
    </SettingsForm>
  );
}
