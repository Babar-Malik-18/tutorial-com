import { readKey } from "@/lib/storage/localStore";
import { httpCatalog } from "./catalog";
import { cacheKey, putCache, request } from "./remote";

/**
 * AskTutor over the real API (M6-FE-1…9). The server builds the lesson context and calls the configured AI service; each
 * student's conversation per lesson is stored on the server and mirrored here so the panel can read it synchronously.
 */
const EMPTY = Object.freeze([]);
const chatKey = (userId, lessonId) => cacheKey("asktutor", `${userId}:${lessonId}`);
const history = (userId, lessonId) => readKey(chatKey(userId, lessonId), EMPTY);
let status = null;

export const httpAskTutor = {
  mock: false,
  chatKey,
  getHistory: history,
  recommend: (courseId) => (courseId ? httpCatalog.listRelated(courseId, 2) : EMPTY),
  /** Whether the server has an AI service configured. Asked once per page load. */
  status() {
    status ??= request("/asktutor/status").catch(() => {
      status = null;
      return { available: null };
    });
    return status;
  },
  /** The student's own conversations, newest first, one per lesson (M6-FE-8). */
  conversations: async () => (await request("/asktutor/conversations")).items,
  async load(userId, lessonId) {
    const { items } = await request(`/asktutor/history?lessonId=${encodeURIComponent(lessonId)}`);
    putCache(chatKey(userId, lessonId), items);
  },
  async ask(userId, lesson, { question, phrase, language = "en", courseId, time }) {
    const { items } = await request("/asktutor/messages", { method: "POST", body: { courseId: courseId ?? lesson.id, lessonId: lesson.id, question, phrase: phrase ?? null, language, time: Number.isFinite(time) ? time : null } });
    putCache(chatKey(userId, lesson.id), [...history(userId, lesson.id), ...items]);
  },
  /** General chats (not about one lesson): the list, one chat's messages, a question, and deleting a chat. */
  threads: async () => (await request("/asktutor/threads")).items,
  threadMessages: async (threadId) => request(`/asktutor/threads/${encodeURIComponent(threadId)}/messages`),
  /** Asks in a chat, or starts a new one when threadId is null. Returns { thread, items } (the question and the answer). */
  chat: async ({ threadId = null, question, language = "en" }) => request("/asktutor/chat", { method: "POST", body: { threadId, question, language } }),
  deleteThread: async (threadId) => request(`/asktutor/threads/${encodeURIComponent(threadId)}`, { method: "DELETE" }),
  async rate(userId, lessonId, messageId, rating) {
    const saved = await request(`/asktutor/messages/${messageId}/rating`, { method: "PUT", body: { rating } });
    putCache(chatKey(userId, lessonId), history(userId, lessonId).map((m) => (m.id === saved.id ? saved : m)));
  },
};
