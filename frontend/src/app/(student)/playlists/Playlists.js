"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card, PageHeader } from "@/components/ui/display";
import { playlistItemHref } from "@/components/watch/PlaylistQueue";
import { Play } from "lucide-react";

const NONE = [];

/** The student's playlists and saved lessons (M4-FE-3). */
export function Playlists() {
  const { user } = useSession();
  useStoredValue(api.engage.playlists.key(user.id), NONE); // re-render when playlists change
  const lists = api.engage.playlists.list(user.id);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.engage.playlists.create(user, name);
      setName("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Playlists" description="Lessons you saved to watch again." />
      <form onSubmit={create} noValidate className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextField className="flex-1" label="New playlist name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} error={error} />
        <Button type="submit" loading={busy}>
          Create playlist
        </Button>
      </form>
      <div className="flex flex-col gap-4">
        {lists.map((list) => (
          <Card key={list.id} as="section" aria-label={list.name} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-headline-sm">
                {list.name} <span className="text-body-md font-normal text-muted">({list.items.length})</span>
              </h2>
              {list.items.length > 0 && (
                <Button size="sm" href={playlistItemHref(list.id, list.items[0])}>
                  <Play className="size-4" aria-hidden="true" /> Play all
                </Button>
              )}
            </div>
            {list.items.length === 0 ? (
              <Alert tone="info" className="mt-3">
                Nothing saved here yet. Use “Save” on a lesson to add it.
              </Alert>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {list.items.map((item) => (
                  <li key={item.lessonId} className="flex items-center justify-between gap-3 py-2">
                    <Link href={playlistItemHref(list.id, item)} className="text-body-md">
                      <span className="font-medium text-primary hover:underline">{item.lessonTitle}</span>
                      <span className="block text-caption-md text-muted">{item.courseTitle}</span>
                    </Link>
                    <Button size="sm" variant="ghost" aria-label={`Remove ${item.lessonTitle} from ${list.name}`} onClick={() => api.engage.playlists.removeItem(user, list.id, item.lessonId)}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
