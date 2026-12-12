import { readKey, writeKey } from "@/lib/storage/localStore";
import { ApiError } from "../errors";

/**
 * Mock viewer engagement: watch history (M4-FE-4, M8-FE-7), likes and comments (M4-FE-2),
 * playlists (M4-FE-3) and lesson notes (M4-FE-5). Everything is stored per user, or per
 * lesson for comments, in localStorage. The real API enforces ownership (Phase 5).
 */
const EMPTY = Object.freeze([]);
const HISTORY_LIMIT = 50;
export const COMMENT_MAX = 500;
export const PLAYLIST_NAME_MAX = 60;
export const DEFAULT_PLAYLIST = "Watch later";

const historyKey = (userId) => `tutorial-com:history:${userId}`;
const likesKey = (userId) => `tutorial-com:likes:${userId}`;
const commentsKey = (lessonId) => `tutorial-com:comments:${lessonId}`;
const playlistsKey = (userId) => `tutorial-com:playlists:${userId}`;
const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function requireUser(user) {
  if (!user?.id) throw new ApiError("UNAUTHENTICATED", "Sign in first.");
}

export function createEngageApi({ allUsers }) {
  const history = {
    key: historyKey,
    list: (userId) => (userId ? readKey(historyKey(userId), EMPTY) : EMPTY),
    /** Records a viewing. A failure must never interrupt playback (M4-FE-4), so it is swallowed here. */
    record(userId, entry) {
      if (!userId) return;
      try {
        const rest = readKey(historyKey(userId), EMPTY).filter((h) => h.lessonId !== entry.lessonId);
        writeKey(historyKey(userId), [{ ...entry, at: new Date().toISOString() }, ...rest].slice(0, HISTORY_LIMIT));
      } catch {
        /* history is best-effort */
      }
    },
  };

  const likes = {
    key: likesKey,
    isLiked: (userId, lessonId) => readKey(likesKey(userId), EMPTY).includes(lessonId),
    /** Likes across the demo accounts in this browser. */
    count: (lessonId) => allUsers().filter((u) => readKey(likesKey(u.id), EMPTY).includes(lessonId)).length,
    async toggle(user, lessonId) {
      await wait();
      requireUser(user);
      const mine = readKey(likesKey(user.id), EMPTY);
      writeKey(likesKey(user.id), mine.includes(lessonId) ? mine.filter((id) => id !== lessonId) : [...mine, lessonId]);
    },
  };

  const comments = {
    key: commentsKey,
    list: (lessonId) => readKey(commentsKey(lessonId), EMPTY),
    /** Empty or over-long comments and signed-out users are rejected (M4-FE-2). */
    async add(user, lessonId, text) {
      await wait();
      requireUser(user);
      const body = typeof text === "string" ? text.trim() : "";
      if (!body) throw new ApiError("VALIDATION_ERROR", "Write a comment first.");
      if (body.length > COMMENT_MAX) throw new ApiError("VALIDATION_ERROR", `Keep comments under ${COMMENT_MAX} characters.`);
      writeKey(commentsKey(lessonId), [{ id: newId("cm"), userId: user.id, name: user.name, text: body, at: new Date().toISOString() }, ...comments.list(lessonId)]);
    },
    async remove(user, lessonId, commentId) {
      await wait();
      requireUser(user);
      const found = comments.list(lessonId).find((c) => c.id === commentId);
      if (!found) throw new ApiError("NOT_FOUND", "That comment no longer exists.");
      if (found.userId !== user.id && !user.roles?.includes("admin")) throw new ApiError("FORBIDDEN", "You can only delete your own comments.");
      writeKey(commentsKey(lessonId), comments.list(lessonId).filter((c) => c.id !== commentId));
    },
  };

  const playlists = {
    key: playlistsKey,
    /** The user's playlists. "Watch later" always exists. */
    list(userId) {
      if (!userId) return EMPTY;
      const stored = readKey(playlistsKey(userId), null);
      return stored ?? DEFAULT_LISTS;
    },
    async create(user, name) {
      await wait();
      requireUser(user);
      const text = typeof name === "string" ? name.trim() : "";
      if (!text) throw new ApiError("VALIDATION_ERROR", "Give the playlist a name.");
      if (text.length > PLAYLIST_NAME_MAX) throw new ApiError("VALIDATION_ERROR", `Keep the name under ${PLAYLIST_NAME_MAX} characters.`);
      const current = playlists.list(user.id);
      if (current.some((p) => p.name.toLowerCase() === text.toLowerCase())) throw new ApiError("VALIDATION_ERROR", "You already have a playlist with that name.");
      writeKey(playlistsKey(user.id), [...current, { id: newId("pl"), name: text, items: [] }]);
    },
    async addItem(user, playlistId, item) {
      await wait();
      requireUser(user);
      const current = playlists.list(user.id);
      const target = current.find((p) => p.id === playlistId);
      if (!target) throw new ApiError("VALIDATION_ERROR", "Choose one of your playlists.");
      if (target.items.some((i) => i.lessonId === item.lessonId)) throw new ApiError("INVALID_STATE", `Already saved in “${target.name}”.`);
      writeKey(playlistsKey(user.id), current.map((p) => (p.id === playlistId ? { ...p, items: [{ ...item, addedAt: new Date().toISOString() }, ...p.items] } : p)));
    },
    async removeItem(user, playlistId, lessonId) {
      await wait();
      requireUser(user);
      writeKey(playlistsKey(user.id), playlists.list(user.id).map((p) => (p.id === playlistId ? { ...p, items: p.items.filter((i) => i.lessonId !== lessonId) } : p)));
    },
  };

  /** Plain-text sample notes for a lesson (M4-FE-5). Real notes come from the Tutor's upload later (M3-FE-1). */
  const notes = {
    sample: (courseTitle, lessonTitle) =>
      `Notes: ${lessonTitle}\nCourse: ${courseTitle}\n\nSample notes (demo content). The Tutor's own notes will appear here once notes upload is connected.\n`,
  };

  // Watch time is measured from real playback only; the demo player is a clock, so nothing is recorded (M9-FE-2).
  const watchProgress = { record: () => {} };
  return { history, likes, comments, playlists, notes, watchProgress, loadLesson: async () => {} };
}

const DEFAULT_LISTS = Object.freeze([Object.freeze({ id: "pl-watch-later", name: DEFAULT_PLAYLIST, items: EMPTY })]);
