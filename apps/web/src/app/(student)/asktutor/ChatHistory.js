"use client";

import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useSession } from "@/lib/session/SessionProvider";
import { api } from "@/lib/api";
import { useCatalog } from "@/lib/hooks";
import { getCourseLessons } from "@/lib/progress";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui/display";
import { Button } from "@/components/ui/Button";

const NONE = [];

/** Every AskTutor conversation the student has had, grouped by lesson (M6-FE-8). Own chats only. */
export function ChatHistory() {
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
