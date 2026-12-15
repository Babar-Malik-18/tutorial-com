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
  follows: (userId) => cacheKey("follows", userId),
  followers: (tutorId) => cacheKey("followers", tutorId),
};
const putComments = (lessonId, fn) => putCache(keys.comments(lessonId), fn(readKey(keys.comments(lessonId), EMPTY)));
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
        // "Continue watching" reads the fraction from the history list, so keep the cached entry in step.
        const list = readKey(keys.history(userId), EMPTY);
        if (list.some((h) => h.lessonId === lessonId && (h.fraction ?? 0) < fraction)) putCache(keys.history(userId), list.map((h) => (h.lessonId === lessonId ? { ...h, fraction } : h)));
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
    /** With `parentId`, the content's Tutor replies (the API checks ownership). */
    async add(user, lessonId, text, { parentId = null } = {}) {
      requireUser(user);
      const created = await request(`/engage/lessons/${enc(lessonId)}/comments`, { method: "POST", body: parentId ? { text, parentId } : { text } });
      putComments(lessonId, (list) => [created, ...list]);
    },
    async remove(user, lessonId, commentId) {
      requireUser(user);
      await request(`/engage/comments/${enc(commentId)}`, { method: "DELETE", body: {} });
      putComments(lessonId, (list) => list.filter((c) => c.id !== commentId && c.parentId !== commentId));
    },
    async pin(user, lessonId, commentId, pinned) {
      requireUser(user);
      await request(`/engage/comments/${enc(commentId)}/pin`, { method: "PUT", body: { pinned } });
      putComments(lessonId, (list) => list.map((c) => ({ ...c, pinned: c.id === commentId ? pinned : pinned ? false : c.pinned })));
    },
    async like(user, lessonId, commentId, liked) {
      requireUser(user);
      const result = await request(`/engage/comments/${enc(commentId)}/like`, { method: "PUT", body: { liked } });
      putComments(lessonId, (list) => list.map((c) => (c.id === commentId ? { ...c, liked: result.liked, likeCount: result.likeCount } : c)));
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
    async rename(user, playlistId, name) {
      requireUser(user);
      const updated = await request(`/engage/playlists/${enc(playlistId)}`, { method: "PUT", body: { name } });
      putCache(keys.playlists(user.id), httpEngage.playlists.list(user.id).map((p) => (p.id === updated.id ? updated : p)));
    },
    async remove(user, playlistId) {
      requireUser(user);
      await request(`/engage/playlists/${enc(playlistId)}`, { method: "DELETE", body: {} });
      putCache(keys.playlists(user.id), httpEngage.playlists.list(user.id).filter((p) => p.id !== playlistId));
    },
  },
  /** Following Tutors (owner's request, 2026-12-14). The user's list is filled at sign-in; a Tutor's count when their profile opens. */
  follows: {
    key: keys.follows,
    countKey: keys.followers,
    list: (userId) => (userId ? readKey(keys.follows(userId), EMPTY) : EMPTY),
    count: (tutorId) => readKey(keys.followers(tutorId), null),
    async load(userId) {
      if (!userId) return;
      try {
        putCache(keys.follows(userId), (await request("/engage/follows")).items.map((f) => f.tutorId));
      } catch {
        /* offline: the button shows the last known state */
      }
    },
    async toggle(user, tutorId, { from = null } = {}) {
      requireUser(user);
      const mine = readKey(keys.follows(user.id), EMPTY);
      const following = !mine.includes(tutorId);
      const result = await request(`/engage/follows/${enc(tutorId)}`, { method: "PUT", body: { following, ...(following && from ? { from } : {}) } });
      putCache(keys.followers(tutorId), result.followers);
      putCache(keys.follows(user.id), result.following ? [tutorId, ...mine.filter((id) => id !== tutorId)] : mine.filter((id) => id !== tutorId));
    },
    /** The signed-in Tutor's followers: total, the last 28 days and the list (private learners stay anonymous). */
    async mine(user) {
      if (!user?.tutorId) return null;
      return request("/engage/followers");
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

