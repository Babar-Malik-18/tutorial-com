"use client";

import { useState } from "react";
import { withBasePath } from "@/lib/basePath";
import { TriangleAlert } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card } from "@/components/ui/display";

/**
 * Permanent account deletion (G12, M2-FE-4), confirmed with the password. Staff accounts and Tutors with published content
 * are refused by the server with the reason, which is shown here. Shown only where the server supports it.
 */
export function DeleteAccountSection() {
  const { user, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!api.auth.deleteAccount) return null;
  const staff = user.roles.includes("admin") || user.roles.includes("checker");

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.auth.deleteAccount(password);
      signOut();
      window.location.replace(withBasePath("/login?deleted=1"));
    } catch (e) {
      setError(e.details?.password ?? e.message);
      setBusy(false);
    }
  };

  return (
    <Card className="border-danger-fg/30 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-headline-sm text-danger-fg">
        <TriangleAlert className="size-5" aria-hidden="true" /> Delete account
      </h2>
      {staff ? (
        <p className="mt-1 text-body-md text-muted">Staff accounts can&apos;t be deleted here. Ask another administrator to remove the account.</p>
      ) : (
        <>
          <p className="mt-1 text-body-md text-muted">
            This permanently deletes your account, your progress, likes, comments, playlists, AskTutor chats and drafts. It can&apos;t be undone.
            {user.roles.includes("tutor") && " If you have published content, ask an administrator to remove it first."}
          </p>
          {!open ? (
            <Button variant="danger" className="mt-4" onClick={() => setOpen(true)}>
              Delete my account
            </Button>
          ) : (
            <form noValidate onSubmit={submit} className="mt-4 flex max-w-md flex-col gap-3">
              {error && <Alert tone="danger">{error}</Alert>}
              <TextField label="Confirm with your password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="danger" loading={busy} disabled={!password}>
                  Delete permanently
                </Button>
                <Button variant="ghost" onClick={() => { setOpen(false); setPassword(""); setError(null); }}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </Card>
  );
}
