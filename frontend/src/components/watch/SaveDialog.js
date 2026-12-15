"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Checkbox, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/display";
import { Modal } from "@/components/ui/interactive";

/**
 * "Save to…" like YouTube (M4-FE-3; owner's request, 2026-12-15): a tick per list saves or removes the lesson at once,
 * and a new list can be created here and gets the lesson straight away. "Watch later" is always first.
 */
export function SaveDialog({ open, onClose, user, lists, item }) {
  const [busy, setBusy] = useState(null);
  const [pending, setPending] = useState({}); // ticks shown at once, before the save finishes
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");

  const toggle = async (list, saved) => {
    setPending((p) => ({ ...p, [list.id]: !saved }));
    setError("");
    try {
      if (saved) await api.engage.playlists.removeItem(user, list.id, item.lessonId);
      else await api.engage.playlists.addItem(user, list.id, item);
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(({ [list.id]: _done, ...rest }) => rest);
    }
  };

  const create = async (e) => {
    e.preventDefault();
    setBusy("new");
    setError("");
    try {
      await api.engage.playlists.create(user, name);
      const made = api.engage.playlists.list(user.id).find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
      if (made) await api.engage.playlists.addItem(user, made.id, item);
      setName("");
      setCreating(false);
    } catch (e2) {
      setError(e2.message);
    } finally {
      setBusy(null);
    }
  };

  const close = () => {
    setCreating(false);
    setError("");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Save to…"
      footer={
        <Button variant="secondary" onClick={close}>
          Done
        </Button>
      }
    >
      <fieldset className="flex max-h-72 flex-col gap-3 overflow-y-auto pe-1">
        <legend className="sr-only">Your playlists</legend>
        {lists.map((list) => {
          const saved = list.items.some((i) => i.lessonId === item.lessonId);
          const shown = pending[list.id] ?? saved;
          return <Checkbox key={list.id} label={list.name} checked={shown} disabled={busy !== null || list.id in pending} onChange={() => toggle(list, saved)} />;
        })}
      </fieldset>
      {creating ? (
        <form onSubmit={create} className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
          <TextField label="New playlist name" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={busy === "new"} disabled={!name.trim()}>
              Create and save
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="ghost" size="sm" className="mt-4" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden="true" /> Create new playlist
        </Button>
      )}
      {error && (
        <Alert tone="danger" className="mt-3">
          {error}
        </Alert>
      )}
    </Modal>
  );
}
