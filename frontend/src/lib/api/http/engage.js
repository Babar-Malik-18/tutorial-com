import { readKey } from "@/lib/storage/localStore";
import { ApiError } from "../errors";
import { cacheKey, putCache, request } from "./remote";

/**
 * Viewer engagement on the server: watch history (M4-FE-4), likes and comments (M4-FE-2), playlists (M4-FE-3). The user's own
 * lists are mirrored into the local cache (filled at sign-in by hydrate); per-lesson comments and like counts are loaded when a
 * lesson is opened. Ownership and access are enforced by the API; titles are taken from the published content there.
 */
const EMPTY = Object.freeze([]);
export const COMMENT_MAX = 500;
export const PLAYLIST_NAME_MAX = 60;
export const DEFAULT_PLAYLIST = "Watch later";

const keys = {
  history: (userId) => cacheKey("history", userId),
  likes: (userId) => cacheKey("likes", userId),
  playlists: (userId) => cacheKey("playlists", userId),
  comments: (lessonId) => cacheKey("comments", lessonId),
  likeCount: (lessonId) => cacheKey("likecount", lessonId),
};
const requireUser = (user) => {
  if (!user?.id) throw new ApiError("UNAUTHENTICATED", "Sign in first.");
};
const enc = encodeURIComponent;

async function loadLesson(user, lessonId) {
  if (!user?.id || !lessonId) return;
  try {
    const detail = await request(`/engage/lessons/${enc(lessonId)}`);
    putCache(keys.likeCount(lessonId), detail.likeCount); // count first, so the comments write below re-renders with both
    const likes = readKey(keys.likes(user.id), EMPTY);
    if (detail.liked !== likes.includes(lessonId)) putCache(keys.likes(user.id), detail.liked ? [...likes, lessonId] : likes.filter((id) => id !== lessonId));
    putCache(keys.comments(lessonId), detail.comments);
  } catch {
    // not watchable by this user, or offline: the lesson simply shows no social data
  }
}

export const httpEngage = {
  history: {
    key: keys.history,
    list: (userId) => (userId ? readKey(keys.history(userId), EMPTY) : EMPTY),
    /** A failure must never interrupt playback (M4-FE-4), so it is swallowed here. */
    async record(userId, entry) {
      if (!userId) return;
      try {
        await request("/engage/history", { method: "POST", body: { courseId: entry.courseId, lessonId: entry.lessonId } });
        const rest = readKey(keys.history(userId), EMPTY).filter((h) => h.lessonId !== entry.lessonId);
        putCache(keys.history(userId), [{ ...entry, at: new Date().toISOString() }, ...rest].slice(0, 50));
      } catch {
        /* history is best-effort */
      }
    },
  },
  /** Watch time for Tutor analytics (M9-FE-2): the share of the lesson actually played. Best-effort, like history. */
  watchProgress: {
    async record(userId, { courseId, lessonId, fraction }) {
      if (!userId) return;
      try {
        await request("/engage/watch-progress", { method: "POST", body: { courseId, lessonId, fraction } });
      } catch {
        /* never interrupts playback */
      }
    },
  },
  likes: {
    key: keys.likes,
    isLiked: (userId, lessonId) => readKey(keys.likes(userId), EMPTY).includes(lessonId),
    count: (lessonId) => readKey(keys.likeCount(lessonId), 0),
    async toggle(user, lessonId) {
      requireUser(user);
      const mine = readKey(keys.likes(user.id), EMPTY);
      const liked = !mine.includes(lessonId);
      const result = await request(`/engage/likes/${enc(lessonId)}`, { method: "PUT", body: { liked } });
      putCache(keys.likeCount(lessonId), result.likeCount);
      putCache(keys.likes(user.id), result.liked ? [...mine.filter((id) => id !== lessonId), lessonId] : mine.filter((id) => id !== lessonId));
    },
  },
  comments: {
    key: keys.comments,
    list: (lessonId) => readKey(keys.comments(lessonId), EMPTY),
    async add(user, lessonId, text) {
      requireUser(user);
      const created = await request(`/engage/lessons/${enc(lessonId)}/comments`, { method: "POST", body: { text } });
      putCache(keys.comments(lessonId), [created, ...readKey(keys.comments(lessonId), EMPTY)]);
    },
    async remove(user, lessonId, commentId) {
      requireUser(user);
      await request(`/engage/comments/${enc(commentId)}`, { method: "DELETE", body: {} });
      putCache(keys.comments(lessonId), readKey(keys.comments(lessonId), EMPTY).filter((c) => c.id !== commentId));
    },
  },
  playlists: {
    key: keys.playlists,
    list: (userId) => (userId ? readKey(keys.playlists(userId), DEFAULT_LISTS) : EMPTY),
    async create(user, name) {
      requireUser(user);
      const created = await request("/engage/playlists", { method: "POST", body: { name } });
      putCache(keys.playlists(user.id), [...httpEngage.playlists.list(user.id), created]);
    },
    async addItem(user, playlistId, item) {
      requireUser(user);
      const updated = await request(`/engage/playlists/${enc(playlistId)}/items`, { method: "POST", body: { courseId: item.courseId, lessonId: item.lessonId } });
      putCache(keys.playlists(user.id), httpEngage.playlists.list(user.id).map((p) => (p.id === updated.id ? updated : p)));
    },
    async removeItem(user, playlistId, lessonId) {
      requireUser(user);
      const updated = await request(`/engage/playlists/${enc(playlistId)}/items/${enc(lessonId)}`, { method: "DELETE", body: {} });
      putCache(keys.playlists(user.id), httpEngage.playlists.list(user.id).map((p) => (p.id === updated.id ? updated : p)));
    },
  },
  /** Opens a lesson's social data (comments, like count). The mock adapter has everything locally, so it needs no loader. */
  loadLesson,
  /** M4-FE-5: the Tutor's own notes are not stored yet (video storage), so only a plain sample file exists. */
  notes: {
    sample: (courseTitle, lessonTitle) => `Notes: ${lessonTitle}\nCourse: ${courseTitle}\n\nThe Tutor has not attached notes to this lesson yet.\n`,
  },
};

const DEFAULT_LISTS = Object.freeze([Object.freeze({ id: "pl-watch-later", name: DEFAULT_PLAYLIST, items: EMPTY })]);

