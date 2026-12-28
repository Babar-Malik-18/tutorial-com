"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BookOpen, ExternalLink, FolderOpen, MessageSquarePlus, MessagesSquare, PlayCircle, SendHorizontal, Sparkles, Trash2 } from "lucide-react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useCatalog, useStoredValue } from "@/lib/hooks";
import { getCourseLessons } from "@/lib/progress";
import { requestedLanguage } from "@/lib/replyLanguage";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Alert, Skeleton } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";
import { ChatText } from "@/components/asktutor/ChatText";

const NONE = [];
const ASK_LIMIT = 500;
const STARTERS = ["What should I learn first as a beginner?", "Recommend a course to learn Python", "Explain the difference between a list and a tuple", "How do I get better at JavaScript?"];
const lessonHref = (l) => (l.type === "Course" ? `/courses/${l.courseId}/learn/${l.lessonId}#asktutor` : `/videos/${l.courseId}#asktutor`);

/** Lesson chats grouped by course or video, like folders. Live: from the server; demo: from this browser's chats. */
function useLessonGroups(userId, version) {
  useCatalog(); // the demo reads lesson titles from the catalog
  const [live, setLive] = useState({ status: api.askTutor.mock ? "ready" : "loading", items: NONE });
  useEffect(() => {
    if (api.askTutor.mock) return undefined;
    let current = true;
    api.askTutor
      .conversations()
      .then((items) => current && setLive({ status: "ready", items }))
      .catch(() => current && setLive({ status: "error", items: NONE }));
    return () => {
      current = false;
    };
  }, [version]);
  const items = api.askTutor.mock
    ? api.catalog.listCourseIds().flatMap((id) => {
        const course = api.catalog.getCourse(id);
        return getCourseLessons(course)
          .map((lesson) => ({ courseId: course.id, lessonId: lesson.id, type: "Course", courseTitle: course.title, lessonTitle: lesson.title, count: api.askTutor.getHistory(userId, lesson.id).length }))
          .filter((l) => l.count > 0);
      })
    : live.items;
  const groups = [];
  for (const item of items) {
    const group = groups.find((g) => g.courseId === item.courseId) ?? groups[groups.push({ courseId: item.courseId, title: item.courseTitle, type: item.type, lessons: [] }) - 1];
    group.lessons.push(item);
  }
  return { status: live.status, groups };
}

/**
 * AskTutor (E01, E02; M6-FE-1…9), laid out like a chat app with projects:
 * - Chats: general questions, such as what to learn next. Answers can link the platform's own courses and videos.
 * - Lessons: every lesson chat, grouped by its course or video, continued here or in the lesson itself.
 */
export function AskTutorHub() {
  const { user } = useSession();
  const [selected, setSelected] = useState({ kind: "new" });
  const [threads, setThreads] = useState({ status: "loading", items: NONE });
  const [version, setVersion] = useState(0);
  const [available, setAvailable] = useState(api.askTutor.mock ? true : null);
  const lessons = useLessonGroups(user.id, version);

  useEffect(() => {
    let current = true;
    api.askTutor
      .threads()
      .then((items) => current && setThreads({ status: "ready", items }))
      .catch(() => current && setThreads({ status: "error", items: NONE }));
    if (!api.askTutor.mock) api.askTutor.status().then((s) => current && setAvailable(s.available));
    return () => {
      current = false;
    };
  }, []);

  const onThreadChanged = (thread) => setThreads((t) => ({ status: "ready", items: [thread, ...t.items.filter((x) => x.id !== thread.id)] }));
  const removeThread = async (thread) => {
    if (!window.confirm(`Delete the chat “${thread.title}”?`)) return;
    await api.askTutor.deleteThread(thread.id);
    setThreads((t) => ({ ...t, items: t.items.filter((x) => x.id !== thread.id) }));
    if (selected.kind === "thread" && selected.id === thread.id) setSelected({ kind: "new" });
  };
  const isSelected = (kind, id) => selected.kind === kind && (selected.id ?? selected.lessonId) === id;

  const sidebar = (
    <nav aria-label="AskTutor chats" className="flex min-h-0 flex-col gap-5">
      <Button onClick={() => setSelected({ kind: "new" })} variant={selected.kind === "new" ? "primary" : "secondary"} className="w-full justify-start">
        <MessageSquarePlus className="size-4" aria-hidden="true" /> New chat
      </Button>

      <section aria-labelledby="chats-heading">
        <h2 id="chats-heading" className="mb-1.5 flex items-center gap-1.5 px-2 text-caption-md font-semibold tracking-wide text-muted uppercase">
          <MessagesSquare className="size-3.5" aria-hidden="true" /> Chats
        </h2>
        {threads.status === "loading" && <Skeleton className="h-16 w-full rounded-control" />}
        {threads.status === "error" && <p className="px-2 text-caption-md text-danger">Your chats could not be loaded.</p>}
        {threads.status === "ready" && threads.items.length === 0 && <p className="px-2 text-caption-md text-muted">No chats yet. Start one with New chat.</p>}
        <ul className="space-y-0.5">
          {threads.items.map((t) => (
            <li key={t.id} className="group flex items-center gap-1">
              <button type="button" onClick={() => setSelected({ kind: "thread", id: t.id })} aria-current={isSelected("thread", t.id) ? "true" : undefined} className={cn("min-w-0 flex-1 truncate rounded-control px-2 py-1.5 text-left text-body-md", isSelected("thread", t.id) ? "bg-primary-soft font-semibold text-primary" : "text-ink hover:bg-neutral-bg")}>
                {t.title}
              </button>
              <button type="button" onClick={() => removeThread(t)} aria-label={`Delete chat ${t.title}`} className="rounded-control p-1.5 text-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-neutral-bg hover:text-danger focus-visible:opacity-100">
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="lessons-heading">
        <h2 id="lessons-heading" className="mb-1.5 flex items-center gap-1.5 px-2 text-caption-md font-semibold tracking-wide text-muted uppercase">
          <FolderOpen className="size-3.5" aria-hidden="true" /> Lessons
        </h2>
        {lessons.status === "loading" && <Skeleton className="h-16 w-full rounded-control" />}
        {lessons.status === "error" && <p className="px-2 text-caption-md text-danger">Your lesson chats could not be loaded.</p>}
        {lessons.status === "ready" && lessons.groups.length === 0 && <p className="px-2 text-caption-md text-muted">Questions you ask while watching appear here, grouped by course or video.</p>}
        <ul className="space-y-2">
          {lessons.groups.map((g) => (
            <li key={g.courseId}>
              <details open className="group/folder">
                <summary className="flex cursor-pointer items-center gap-1.5 rounded-control px-2 py-1 text-body-md font-semibold text-ink hover:bg-neutral-bg">
                  {g.type === "Video" ? <PlayCircle className="size-4 shrink-0 text-muted" aria-hidden="true" /> : <BookOpen className="size-4 shrink-0 text-muted" aria-hidden="true" />}
                  <span className="truncate">{g.title}</span>
                </summary>
                <ul className="mt-0.5 ml-4 space-y-0.5 border-l border-line pl-2">
                  {g.lessons.map((l) => (
                    <li key={l.lessonId}>
                      <button type="button" onClick={() => setSelected({ kind: "lesson", ...l })} aria-current={isSelected("lesson", l.lessonId) ? "true" : undefined} className={cn("flex w-full items-center justify-between gap-2 rounded-control px-2 py-1 text-left text-body-md", isSelected("lesson", l.lessonId) ? "bg-primary-soft font-semibold text-primary" : "text-ink hover:bg-neutral-bg")}>
                        <span className="truncate">{g.type === "Video" ? "Video chat" : l.lessonTitle}</span>
                        <span className="shrink-0 text-caption-md text-muted">{l.count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </nav>
  );

  return (
    <div className="mx-auto grid max-w-[1600px] gap-6 lg:h-[calc(100dvh/var(--app-zoom)-8.5rem)] lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="min-h-0 overflow-y-auto rounded-card border border-line bg-surface p-3 max-lg:max-h-80">{sidebar}</aside>
      <section aria-label="Conversation" className="flex min-h-[32rem] flex-col overflow-hidden rounded-card border border-line bg-surface">
        {api.askTutor.mock && <Alert tone="warning" className="m-3 mb-0">Mock assistant: replies are samples. No AI service is connected in this demo.</Alert>}
        {available === false && <Alert tone="warning" className="m-3 mb-0">AskTutor is not set up on this server yet: no AI service key is configured.</Alert>}
        {selected.kind === "lesson" ? (
          <LessonChat key={selected.lessonId} userId={user.id} lesson={selected} available={available} onAsked={() => setVersion((n) => n + 1)} />
        ) : (
          <GeneralChat key={selected.kind === "thread" ? selected.id : "new"} threadId={selected.kind === "thread" ? selected.id : null} available={available} onThreadChanged={(thread) => {
            onThreadChanged(thread);
            setSelected({ kind: "thread", id: thread.id });
          }} />
        )}
      </section>
    </div>
  );
}

function Messages({ items, busy, empty }) {
  const listRef = useRef(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [items.length, busy]);
  return (
    <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8">
      {items.length === 0 && !busy ? (
        empty
      ) : (
        <ul className="mx-auto max-w-3xl space-y-4" aria-live="polite" aria-label="Messages">
          {items.map((m) => (
            <li key={m.id} className={cn("text-body-md", m.role === "user" ? "ms-auto w-fit max-w-[85%] rounded-card bg-primary-soft px-4 py-2.5" : "max-w-full")}>
              {m.role === "user" ? (
                <>
                  {m.phrase && <p className="text-caption-md text-muted">About: “{m.phrase}”</p>}
                  <p className="whitespace-pre-line text-ink">{m.text}</p>
                </>
              ) : (
                <div className="flex gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-ai-gradient text-white" aria-hidden="true">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="sr-only">AskTutor:</p>
                    <ChatText text={m.text} />
                  </div>
                </div>
              )}
            </li>
          ))}
          {busy && <li className="text-body-md text-muted">AskTutor is thinking…</li>}
        </ul>
      )}
    </div>
  );
}

/** Replies start in the student's subtitle language, like AskTutor beside a video, until they pick another one. */
function useReplyLanguage() {
  const { user } = useSession();
  const preferred = useStoredValue(api.preferences.languageKey(user.id), "en");
  return api.subtitles.listLanguages().some((l) => l.code === preferred) ? preferred : "en";
}

function Composer({ onSend, busy, disabled, placeholder }) {
  const [question, setQuestion] = useState("");
  const languages = api.subtitles.listLanguages();
  const preferred = useReplyLanguage();
  const [chosen, setLanguage] = useState(null);
  const language = chosen ?? preferred;
  const submit = async (event) => {
    event.preventDefault();
    if (!question.trim() || busy) return;
    const requested = requestedLanguage(question); // "reply in Hindi" switches the chat to Hindi (M6-FE-9)
    if (requested) setLanguage(requested);
    if (await onSend({ question, language: requested ?? language })) setQuestion("");
  };
  return (
    <form onSubmit={submit} className="shrink-0 border-t border-line p-3 sm:px-8">
      <div className="mx-auto max-w-3xl rounded-card border border-line bg-page p-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        <label htmlFor="hub-question" className="sr-only">
          Your question
        </label>
        <textarea
          id="hub-question"
          rows={2}
          maxLength={ASK_LIMIT}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
          placeholder={placeholder}
          className="w-full resize-none bg-transparent px-2 py-1 text-body-md text-ink outline-none placeholder:text-subtle"
        />
        <div className="flex items-center gap-2 px-1">
          <label className="flex items-center gap-1.5 text-caption-md text-muted">
            Reply in
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded-control border border-line bg-surface px-2 py-1 text-ink">
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <span className="ms-auto text-caption-md text-muted tabular-nums">
            {question.length}/{ASK_LIMIT}
          </span>
          <Button type="submit" variant="ai" size="sm" loading={busy} disabled={disabled || !question.trim()}>
            <SendHorizontal className="size-4" aria-hidden="true" /> Send
          </Button>
        </div>
      </div>
    </form>
  );
}

/** A general chat: a new one until the first answer arrives, then a saved, titled conversation. */
function GeneralChat({ threadId, available, onThreadChanged }) {
  const [state, setState] = useState({ status: threadId ? "loading" : "ready", items: NONE });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [starter, setStarter] = useState(null);
  const replyLanguage = useReplyLanguage();
  useEffect(() => {
    if (!threadId) return undefined;
    let current = true;
    api.askTutor
      .threadMessages(threadId)
      .then(({ items }) => current && setState((s) => (s.items.length ? s : { status: "ready", items })))
      .catch(() => current && setState({ status: "error", items: NONE }));
    return () => {
      current = false;
    };
  }, [threadId]);

  const send = async ({ question, language }) => {
    setBusy(true);
    setError(null);
    try {
      const { thread, items } = await api.askTutor.chat({ threadId, question, language });
      setState((s) => ({ status: "ready", items: [...s.items, ...items] }));
      if (thread.id !== threadId) onThreadChanged(thread);
      return true;
    } catch (e) {
      setError(e.message || "AskTutor could not answer right now. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const empty = (
    <div className="mx-auto flex max-w-2xl flex-col items-center py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-ai-gradient text-white" aria-hidden="true">
        <Sparkles className="size-6" />
      </span>
      <h1 className="mt-4 text-headline-md">Ask AskTutor anything</h1>
      <p className="mt-1 text-body-md text-muted">Programming questions, what to learn next, or a course to start with. Suggestions link straight to courses and videos on Tutorial.com.</p>
      <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
        {STARTERS.map((s) => (
          <button key={s} type="button" disabled={busy || available === false} onClick={() => { setStarter(s); send({ question: s, language: replyLanguage }).then(() => setStarter(null)); }} className="rounded-card border border-line px-4 py-3 text-left text-body-md text-ink hover:border-primary hover:bg-primary-soft/40 disabled:opacity-60">
            {s}
          </button>
        ))}
      </div>
    </div>
  );

  const items = starter && !state.items.length ? [{ id: "starter", role: "user", text: starter }] : state.items;
  return (
    <>
      {state.status === "loading" ? <div className="flex-1 p-6"><Skeleton className="h-32 w-full rounded-card" /></div> : state.status === "error" ? <Alert tone="danger" className="m-4">This chat could not be loaded.</Alert> : <Messages items={items} busy={busy} empty={empty} />}
      {error && <Alert tone="danger" className="mx-4 mb-2">{error}</Alert>}
      <Composer onSend={send} busy={busy} disabled={available === false} placeholder="Ask a programming question, or what to learn next…" />
    </>
  );
}

/** A lesson chat, stored with the lesson: continue it here, or open the lesson to ask with the video in view. */
function LessonChat({ userId, lesson, available, onAsked }) {
  const history = useStoredValue(api.askTutor.chatKey(userId, lesson.lessonId), NONE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!api.askTutor.mock) api.askTutor.load(userId, lesson.lessonId).catch(() => setError("This lesson chat could not be loaded."));
  }, [userId, lesson.lessonId]);

  const send = async ({ question, language }) => {
    setBusy(true);
    setError(null);
    try {
      await api.askTutor.ask(userId, { id: lesson.lessonId, title: lesson.lessonTitle }, { question, language, courseId: lesson.courseId });
      onAsked();
      return true;
    } catch (e) {
      setError(e.message || "AskTutor could not answer right now. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-8">
        <div className="min-w-0">
          <h1 className="truncate text-headline-sm">{lesson.type === "Video" ? lesson.courseTitle : lesson.lessonTitle}</h1>
          <p className="truncate text-caption-md text-muted">
            {lesson.type === "Course" ? `${lesson.courseTitle} · ` : ""}
            {lesson.lastAt ? `Last asked ${formatDate(lesson.lastAt)}` : "Lesson chat"}
          </p>
        </div>
        <Link href={lessonHref(lesson)} className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-1.5 text-body-md font-medium text-ink hover:bg-neutral-bg">
          <ExternalLink className="size-4" aria-hidden="true" /> Open {lesson.type === "Video" ? "video" : "lesson"}
        </Link>
      </header>
      <Messages items={history} busy={busy} empty={<p className="text-center text-body-md text-muted">No messages in this lesson chat yet.</p>} />
      {error && <Alert tone="danger" className="mx-4 mb-2">{error}</Alert>}
      <Composer onSend={send} busy={busy} disabled={available === false} placeholder="Ask a follow-up about this lesson…" />
    </>
  );
}
