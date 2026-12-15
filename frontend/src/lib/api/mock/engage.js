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
const followsKey = (userId) => `tutorial-com:follows:${userId}`;
const followedAtKey = (userId) => `tutorial-com:followed-at:${userId}`;
const followFromKey = (userId) => `tutorial-com:follow-from:${userId}`; // tutorId → the content followed from
const DAY_MS = 24 * 60 * 60 * 1000;
const wait = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function requireUser(user) {
  if (!user?.id) throw new ApiError("UNAUTHENTICATED", "Sign in first.");
}

export function createEngageApi({ allUsers, isPrivate = () => false, contentTitle = () => null }) {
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
    /** `options.parentId` makes it a reply, which only the content's Tutor writes (`options.asTutor`; the API checks ownership). */
    async add(user, lessonId, text, { parentId = null, asTutor = false } = {}) {
      await wait();
      requireUser(user);
      const body = typeof text === "string" ? text.trim() : "";
      if (!body) throw new ApiError("VALIDATION_ERROR", "Write a comment first.");
      if (body.length > COMMENT_MAX) throw new ApiError("VALIDATION_ERROR", `Keep comments under ${COMMENT_MAX} characters.`);
      if (parentId && !asTutor) throw new ApiError("FORBIDDEN", "Only the Tutor of this content replies to comments.");
      if (parentId && !comments.list(lessonId).some((c) => c.id === parentId && !c.parentId)) throw new ApiError("NOT_FOUND", "That comment no longer exists.");
      const created = { id: newId("cm"), userId: user.id, name: user.name, text: body, at: new Date().toISOString(), parentId, byTutor: Boolean(asTutor), pinned: false, likedBy: [] };
      writeKey(commentsKey(lessonId), [created, ...comments.list(lessonId)]);
    },
    /** The content's Tutor deletes any comment on it (`asTutor`); replies go with their comment. */
    async remove(user, lessonId, commentId, { asTutor = false } = {}) {
      await wait();
      requireUser(user);
      const found = comments.list(lessonId).find((c) => c.id === commentId);
      if (!found) throw new ApiError("NOT_FOUND", "That comment no longer exists.");
      if (found.userId !== user.id && !asTutor && !user.roles?.includes("admin")) throw new ApiError("FORBIDDEN", "You can only delete your own comments.");
      writeKey(commentsKey(lessonId), comments.list(lessonId).filter((c) => c.id !== commentId && c.parentId !== commentId));
    },
    /** One pinned comment per lesson; pinning another unpins the first. Replies can't be pinned. */
    async pin(user, lessonId, commentId, pinned) {
      await wait();
      requireUser(user);
      const found = comments.list(lessonId).find((c) => c.id === commentId);
      if (!found) throw new ApiError("NOT_FOUND", "That comment no longer exists.");
      if (found.parentId) throw new ApiError("VALIDATION_ERROR", "Replies can't be pinned.");
      writeKey(commentsKey(lessonId), comments.list(lessonId).map((c) => ({ ...c, pinned: c.id === commentId ? pinned : pinned ? false : c.pinned })));
    },
    async like(user, lessonId, commentId, liked) {
      await wait();
      requireUser(user);
      writeKey(commentsKey(lessonId), comments.list(lessonId).map((c) => (c.id === commentId ? { ...c, likedBy: liked ? [...new Set([...(c.likedBy ?? []), user.id])] : (c.likedBy ?? []).filter((id) => id !== user.id) } : c)));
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
    /** Renames one of the user's own lists (owner's request, 2026-12-15). "Watch later" keeps its name. */
    async rename(user, playlistId, name) {
      await wait();
      requireUser(user);
      const current = playlists.list(user.id);
      const target = ownList(current, playlistId);
      const text = typeof name === "string" ? name.trim() : "";
      if (!text) throw new ApiError("VALIDATION_ERROR", "Give the playlist a name.");
      if (text.length > PLAYLIST_NAME_MAX) throw new ApiError("VALIDATION_ERROR", `Keep the name under ${PLAYLIST_NAME_MAX} characters.`);
      if (current.some((p) => p.id !== target.id && p.name.toLowerCase() === text.toLowerCase())) throw new ApiError("VALIDATION_ERROR", "You already have a playlist with that name.");
      writeKey(playlistsKey(user.id), current.map((p) => (p.id === target.id ? { ...p, name: text } : p)));
    },
    /** Deletes one of the user's own lists; the videos themselves are not touched. */
    async remove(user, playlistId) {
      await wait();
      requireUser(user);
      const current = playlists.list(user.id);
      const target = ownList(current, playlistId);
      writeKey(playlistsKey(user.id), current.filter((p) => p.id !== target.id));
    },
  };
  function ownList(current, playlistId) {
    const target = current.find((p) => p.id === playlistId);
    if (!target) throw new ApiError("NOT_FOUND", "Playlist not found.");
    if (target.name === DEFAULT_PLAYLIST) throw new ApiError("VALIDATION_ERROR", `“${DEFAULT_PLAYLIST}” is always there and can't be renamed or deleted.`);
    return target;
  }

  /** Plain-text sample notes for a lesson (M4-FE-5). Real notes come from the Tutor's upload later (M3-FE-1). */
  const notes = {
    sample: (courseTitle, lessonTitle) =>
      `Notes: ${lessonTitle}\nCourse: ${courseTitle}\n\nSample notes (demo content). The Tutor's own notes will appear here once notes upload is connected.\n`,
  };

  // Watch time is measured from real playback only; the demo player is a clock, so nothing is recorded (M9-FE-2).
  const watchProgress = { record: () => {} };
  /** Following Tutors (owner's request, 2026-12-14; replaces the excluded Subscribe). Counts are across this browser's demo accounts. */
  const follows = {
    key: followsKey,
    countKey: (tutorId) => `tutorial-com:followers:${tutorId}`,
    list: (userId) => (userId ? readKey(followsKey(userId), EMPTY) : EMPTY),
    count: (tutorId) => allUsers().filter((u) => readKey(followsKey(u.id), EMPTY).includes(tutorId)).length,
    load: async () => {},
    async toggle(user, tutorId, { from = null } = {}) {
      await wait();
      requireUser(user);
      if (user.tutorId === tutorId) throw new ApiError("VALIDATION_ERROR", "You can't follow yourself.");
      const mine = follows.list(user.id);
      writeKey(followsKey(user.id), mine.includes(tutorId) ? mine.filter((id) => id !== tutorId) : [tutorId, ...mine]);
      writeKey(followedAtKey(user.id), { ...readKey(followedAtKey(user.id), {}), [tutorId]: new Date().toISOString() });
      if (!mine.includes(tutorId)) writeKey(followFromKey(user.id), { ...readKey(followFromKey(user.id), {}), [tutorId]: from && contentTitle(from, tutorId) ? from : null });
    },
    /**
     * A Tutor's own followers (owner's request, 2026-12-15), like a channel's subscriber list: the total, the last 28 days
     * day by day, and who they are. A learner whose profile is private shows as "Private learner".
     */
    async mine(user) {
      await wait();
      if (!user?.tutorId) return null;
      const items = allUsers()
        .filter((u) => u.id !== user.id && follows.list(u.id).includes(user.tutorId))
        .map((u) => {
          const hidden = isPrivate(u.id);
          return { id: hidden ? null : u.id, name: hidden ? "Private learner" : u.name, private: hidden, at: readKey(followedAtKey(u.id), {})[user.tutorId] ?? null };
        })
        .sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
      return { total: items.length, ...followersByDay(items), bySource: follows.sources(user.tutorId), items };
    },
    /** Where a Tutor's followers came from: [{ contentId, title, type, followers }], most first; contentId null = the profile. */
    sources(tutorId) {
      const counts = new Map();
      for (const u of allUsers()) {
        if (!follows.list(u.id).includes(tutorId)) continue;
        const from = readKey(followFromKey(u.id), {})[tutorId] ?? null;
        counts.set(from, (counts.get(from) ?? 0) + 1);
      }
      return [...counts]
        .map(([contentId, n]) => {
          const found = contentId ? contentTitle(contentId, tutorId) : null;
          return { contentId: found ? contentId : null, title: found?.title ?? null, type: found?.type ?? null, followers: n };
        })
        .sort((a, b) => b.followers - a.followers);
    },
  };

  return { history, likes, comments, playlists, notes, watchProgress, follows, loadLesson: async () => {} };
}

const DEFAULT_LISTS = Object.freeze([Object.freeze({ id: "pl-watch-later", name: DEFAULT_PLAYLIST, items: EMPTY })]);

/** The last 28 days of a followers list, for the Tutor's chart: new followers on each day (as the API sends it). */
export function followersByDay(items, now = Date.now()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = today.getTime() - 27 * DAY_MS;
  const dated = items.map((f) => (f.at ? new Date(f.at).getTime() : 0));
  const byDay = Array.from({ length: 28 }, (_, i) => {
    const from = start + i * DAY_MS;
    return { day: new Date(from).toISOString().slice(0, 10), followers: dated.filter((t) => t >= from && t < from + DAY_MS).length };
  });
  return { last28Days: dated.filter((t) => t >= start).length, byDay };
}
