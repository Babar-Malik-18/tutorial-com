"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Alert, Card } from "@/components/ui/display";

/**
 * Shared shell for a settings section. `onSave` must throw on failure. A failed
 * save shows an error and never claims the new value was applied.
 */
export function SettingsForm({ title, description, onSave, children }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await onSave();
      setMessage({ tone: "success", text: "Settings saved." });
    } catch (e) {
      setMessage({ tone: "danger", text: e.message || "Your settings could not be saved. The previous settings are unchanged." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-headline-sm">{title}</h2>
      {description && <p className="mt-1 text-body-md text-muted">{description}</p>}
      {message && (
        <Alert tone={message.tone} className="mt-4">
          {message.text}
        </Alert>
      )}
      <form noValidate onSubmit={submit} className="mt-5 flex flex-col gap-4">
        {children}
        <Button type="submit" loading={busy} className="self-start">
          Save settings
        </Button>
      </form>
    </Card>
  );
}
