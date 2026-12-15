"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useStoredValue } from "@/lib/hooks";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Card, PageHeader } from "@/components/ui/display";
import { Modal } from "@/components/ui/interactive";
import { Pagination, usePaged } from "@/components/ui/Table";
import { playlistItemHref } from "@/components/watch/PlaylistQueue";
import { Pencil, Play, Trash2 } from "lucide-react";

const NONE = [];

/** The student's playlists and saved lessons (M4-FE-3); their own lists can be renamed or deleted, "Watch later" stays. */
export function Playlists() {
  const { user } = useSession();
  useStoredValue(api.engage.playlists.key(user.id), NONE); // re-render when playlists change
  const lists = api.engage.playlists.list(user.id);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState(null); // { list, mode: "rename" | "delete", name }
  const [editError, setEditError] = useState(null);
  const confirmEdit = async () => {
    setBusy(true);
    setEditError(null);
    try {
      if (editing.mode === "rename") await api.engage.playlists.rename(user, editing.list.id, editing.name);
      else await api.engage.playlists.remove(user, editing.list.id);
      setEditing(null);
    } catch (e) {
      setEditError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const openEdit = (list, mode) => {
    setEditError(null);
    setEditing({ list, mode, name: list.name });
  };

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
              <div className="flex flex-wrap gap-2">
                {list.items.length > 0 && (
                  <Button size="sm" href={playlistItemHref(list.id, list.items[0])}>
                    <Play className="size-4" aria-hidden="true" /> Play all
                  </Button>
                )}
                {list.name !== "Watch later" && (
                  <>
                    <Button size="sm" variant="secondary" aria-label={`Rename ${list.name}`} onClick={() => openEdit(list, "rename")}>
                      <Pencil className="size-4" aria-hidden="true" /> Rename
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Delete ${list.name}`} onClick={() => openEdit(list, "delete")}>
                      <Trash2 className="size-4" aria-hidden="true" /> Delete
                    </Button>
                  </>
                )}
              </div>
            </div>
            {list.items.length === 0 ? (
              <Alert tone="info" className="mt-3">
                Nothing saved here yet. Use “Save” on a lesson to add it.
              </Alert>
            ) : (
              <PlaylistItems list={list} user={user} />
            )}
          </Card>
        ))}
      </div>
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.mode === "delete" ? "Delete playlist?" : "Rename playlist"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button variant={editing?.mode === "delete" ? "danger" : "primary"} loading={busy} onClick={confirmEdit}>
              {editing?.mode === "delete" ? "Delete" : "Save"}
            </Button>
          </>
        }
      >
        {editing?.mode === "delete" ? (
          <p className="text-body-md">
            “{editing.list.name}” and its {editing.list.items.length} saved {editing.list.items.length === 1 ? "lesson" : "lessons"} will be removed from your playlists. The lessons themselves stay available.
          </p>
        ) : (
          editing && <TextField label="Playlist name" value={editing.name} maxLength={60} autoFocus onChange={(e) => setEditing((v) => ({ ...v, name: e.target.value }))} />
        )}
        {editError && (
          <Alert tone="danger" className="mt-3">
            {editError}
          </Alert>
        )}
      </Modal>
    </div>
  );
}

/** One playlist's saved lessons, 10 per page. */
function PlaylistItems({ list, user }) {
  const { shown, pager } = usePaged(list.items, 10);
  return (
    <div data-paged className="scroll-mt-24">
      <ul className="mt-3 divide-y divide-line">
        {shown.map((item) => (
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
      <Pagination {...pager} label={`${list.name} pages`} className="mt-2" />
    </div>
  );
}
