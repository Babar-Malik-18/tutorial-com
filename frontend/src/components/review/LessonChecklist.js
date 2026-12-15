"use client";

import { useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { api } from "@/lib/api";
import { lessonKeysOf, reviewProgressOf } from "@/lib/governance";
import { Checkbox } from "@/components/ui/Field";
import { Alert, ProgressBar } from "@/components/ui/display";

/**
 * Course review progress (owner's request, 2026-12-15): the assigned Checker ticks each lesson as they review it; the Admin
 * sees the same list read-only and "4/9 lessons reviewed". Ticks show at once and are saved in the background.
 */
export function LessonChecklist({ submission, checkerId = null }) {
  const [pending, setPending] = useState({});
  const [error, setError] = useState(null);
  const editable = Boolean(checkerId) && submission.status === "WithChecker";
  const keys = lessonKeysOf(submission);
  const saved = new Set(submission.reviewedLessons ?? []);
  const isDone = (key) => pending[key] ?? saved.has(key);
  const progress = reviewProgressOf(submission) ?? { reviewed: 0, total: keys.length };
  const reviewed = editable ? keys.filter(isDone).length : progress.reviewed;
  if (!keys.length) return null;

  const toggle = async (key) => {
    const next = !isDone(key);
    setPending((p) => ({ ...p, [key]: next }));
    setError(null);
    try {
      await api.review.markLesson(submission.id, checkerId, key, next);
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(({ [key]: _done, ...rest }) => rest);
    }
  };

  return (
    <section aria-label="Lessons reviewed" className="mt-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-headline-sm">Lessons reviewed</h2>
        <span className="text-body-md font-semibold text-ink">
          {reviewed}/{keys.length}
        </span>
      </div>
      <ProgressBar value={(reviewed / keys.length) * 100} label={`${reviewed} of ${keys.length} lessons reviewed`} className="mt-2" />
      {editable && <p className="mt-2 text-caption-md text-muted">Tick each lesson once you have watched and checked it. The administrator sees your progress.</p>}
      <ol className="mt-3 flex flex-col gap-3">
        {(submission.sections ?? []).map((s, i) => (
          <li key={`s-${i}`}>
            <p className="text-caption-md font-semibold tracking-wide text-muted uppercase">{s.title || `Section ${i + 1}`}</p>
            <ul className="mt-1 flex flex-col gap-1.5">
              {(s.lessons ?? []).map((l, j) => {
                const key = `${i}:${j}`;
                const label = `${j + 1}. ${l.title || "Untitled lesson"}`;
                return (
                  <li key={key}>
                    {editable ? (
                      <Checkbox label={label} checked={isDone(key)} disabled={key in pending} onChange={() => toggle(key)} />
                    ) : (
                      <span className="flex items-center gap-2 text-body-md">
                        {saved.has(key) ? <CheckCircle2 className="size-4 text-success-fg" aria-label="Reviewed" /> : <Circle className="size-4 text-subtle" aria-label="Not reviewed yet" />}
                        {label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {error && (
        <Alert tone="danger" className="mt-3">
          {error}
        </Alert>
      )}
    </section>
  );
}
