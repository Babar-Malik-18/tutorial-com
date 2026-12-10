"use client";

import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/hooks";
import { getCourseLessons } from "@/lib/progress";
import { Alert, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/display";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";

const NONE = [];

/** Every AskTutor conversation the student has had, grouped by lesson (M6-FE-8). Own chats only. */
export function ChatHistory() {
  return api.askTutor.mock ? <DemoChats /> : <LiveChats />;
}

/** Real mode: the conversations stored on the server, newest first. */
function LiveChats() {
  const [state, setState] = useState({ status: "loading", items: NONE });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    api.askTutor
      .conversations()
      .then((items) => live && setState({ status: "ready", items }))
      .catch(() => live && setState({ status: "error", items: NONE }));
    return () => {
      live = false;
    };
  }, [attempt]);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="AskTutor chats" description="Your questions and AskTutor's answers, by lesson. Only you can see them." />
      {state.status === "loading" && <Skeleton className="h-40 w-full rounded-card" />}
      {state.status === "error" && (
        <Alert tone="danger">
          Your chats could not be loaded.{" "}
          <button type="button" className="font-medium underline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </Alert>
      )}
      {state.status === "ready" && state.items.length === 0 && (
        <EmptyState icon={MessageSquareText} title="No conversations yet" description="Open a lesson and ask AskTutor a question. Your chats are kept here." action={<Button href="/explore">Find a lesson</Button>} />
      )}
      {state.status === "ready" && state.items.length > 0 && (
        <div className="flex flex-col gap-4">
          {state.items.map((c) => (
            <Card key={`${c.courseId}:${c.lessonId}`} as="section" aria-label={c.lessonTitle} className="p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-headline-sm">{c.lessonTitle}</h2>
                <span className="text-caption-md text-muted">
                  {c.count} {c.count === 1 ? "message" : "messages"} · {formatDate(c.lastAt)}
                </span>
              </div>
              {c.type === "Course" && <p className="text-caption-md text-muted">{c.courseTitle}</p>}
              <ul className="mt-3 space-y-2">
                {c.messages.map((m) => (
                  <li key={m.id} className="text-body-md">
                    <span className="font-semibold text-muted">{m.role === "user" ? "You" : "AskTutor"}: </span>
                    <span className="line-clamp-3 whitespace-pre-line">{m.text}</span>
                  </li>
                ))}
              </ul>
              <Link href={c.type === "Course" ? `/courses/${c.courseId}/learn/${c.lessonId}#asktutor` : `/videos/${c.courseId}#asktutor`} className="mt-3 inline-block text-body-md font-medium text-primary hover:underline">
                Continue in this lesson
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/** Demo mode: chats kept in this browser, with sample answers. */
function DemoChats() {
  useCatalog(); // re-render when the live catalogue loads or changes
  const { user } = useSession();
  useSyncExternalStore(api.subscribe, () => api.askTutor.getHistory(user.id, "_"), () => NONE);
  const chats = api.catalog
    .listCourseIds()
    .flatMap((id) => {
      const course = api.catalog.getCourse(id);
      return getCourseLessons(course).map((lesson) => ({ course, lesson, messages: api.askTutor.getHistory(user.id, lesson.id) }));
    })
    .filter((c) => c.messages.length > 0);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="AskTutor chats" description="Your questions and AskTutor's answers, by lesson." />
      <Alert tone="warning" className="mb-4">
        Mock assistant: answers are samples. No AI service is connected yet.
      </Alert>
      {chats.length === 0 ? (
        <EmptyState icon={MessageSquareText} title="No conversations yet" description="Open a lesson and ask AskTutor a question. Your chats are kept here." action={<Button href="/my-courses">Go to your courses</Button>} />
      ) : (
        <div className="flex flex-col gap-4">
          {chats.map(({ course, lesson, messages }) => (
            <Card key={lesson.id} as="section" aria-label={lesson.title} className="p-5">
              <h2 className="text-headline-sm">{lesson.title}</h2>
              <p className="text-caption-md text-muted">{course.title}</p>
              <ul className="mt-3 space-y-2">
                {messages.map((m) => (
                  <li key={m.id} className="text-body-md">
                    <span className="font-semibold text-muted">{m.role === "user" ? "You" : "AskTutor"}: </span>
                    {m.text}
                  </li>
                ))}
              </ul>
              <Link href={`/courses/${course.id}/learn/${lesson.id}#asktutor`} className="mt-3 inline-block text-body-md font-medium text-primary hover:underline">
                Continue in this lesson
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
