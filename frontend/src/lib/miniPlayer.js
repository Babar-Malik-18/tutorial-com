import { useSyncExternalStore } from "react";

/**
 * The mini player (M4-FE-9, owner's request 2026-12-14): what keeps playing in a corner while the learner browses. One
 * item at a time, held in memory for this tab: { title, src, poster, mediaId, href, time, durationHint }. `src` is null in
 * the demo, where a clock stands in for the video.
 */
let current = null;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

export const miniPlayer = {
  get: () => current,
  open(item) {
    current = { ...item, openedAt: Date.now() };
    emit();
  },
  close() {
    if (!current) return;
    current = null;
    emit();
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const useMiniPlayer = () => useSyncExternalStore(miniPlayer.subscribe, miniPlayer.get, () => null);

/** Watch pages show the full player, so the mini player steps aside on them. */
export const isWatchPath = (path = "") => /^\/videos\/[^/]+|^\/courses\/[^/]+\/learn\//.test(path);
