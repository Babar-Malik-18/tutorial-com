"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, ChevronDown, Lock, PlayCircle } from "lucide-react";
import { formatDuration, formatDurationLong, pluralize } from "@/lib/format";
import { cn } from "@/lib/cn";

/**
 * Course content accordion (D01/D02). Free-preview lessons can be opened by
 * anyone. Other lessons need enrollment (M4-FE-1, M5-FE-1).
 */
export function Curriculum({ course, enrolled = false, completedLessonIds = [] }) {
  // null = the user has not toggled anything yet: the first section is open by default. Derived (not captured at mount),
  // because on a direct link the course detail can arrive after this component first renders.
  const [chosen, setChosen] = useState(null);
  const openIds = chosen ?? new Set(course.sections.slice(0, 1).map((s) => s.id));
  const setOpenIds = (update) => setChosen((prev) => (typeof update === "function" ? update(prev ?? openIds) : update));
  const allOpen = course.sections.length > 0 && course.sections.every((s) => openIds.has(s.id));
  const done = new Set(completedLessonIds);

  const toggle = (id) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-body-md text-muted">
          {pluralize(course.sections.length, "section")} · {pluralize(course.lessonCount, "lesson")} · {formatDurationLong(course.durationSec)} total
        </p>
        <button type="button" className="text-body-md font-semibold text-primary hover:underline" onClick={() => setOpenIds(allOpen ? new Set() : new Set(course.sections.map((s) => s.id)))}>
          {allOpen ? "Collapse all" : "Expand all"}
        </button>
      </div>
      <div className="flex flex-col gap-3">
        {course.sections.map((section, si) => {
          const open = openIds.has(section.id);
          const sectionDuration = section.lessons.reduce((sum, l) => sum + l.durationSec, 0);
          return (
            <div key={section.id} className="overflow-hidden rounded-thumb border border-line">
              <h3>
                <button
                  type="button"
                  onClick={() => toggle(section.id)}
                  aria-expanded={open}
                  aria-controls={`${section.id}-panel`}
                  className="flex w-full items-center gap-3 bg-page px-4 py-3 text-left hover:bg-neutral-bg"
                >
                  <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform", open && "rotate-180")} aria-hidden="true" />
                  <span className="flex-1 text-body-md font-semibold text-ink">
                    Section {si + 1}: {section.title}
                  </span>
                  <span className="hidden text-caption-md text-muted sm:inline">
                    {pluralize(section.lessons.length, "lesson")} · {formatDurationLong(sectionDuration)}
                  </span>
                </button>
              </h3>
              {open && (
                <ul id={`${section.id}-panel`} className="divide-y divide-line">
                  {section.lessons.map((lesson, li) => {
                    const accessible = enrolled || lesson.isFreePreview;
                    const isDone = done.has(lesson.id);
                    const Icon = isDone ? CheckCircle2 : accessible ? PlayCircle : Lock;
                    return (
                      <li key={lesson.id} className="flex items-center gap-3 px-4 py-3">
                        <Icon className={cn("size-4 shrink-0", isDone ? "text-success-fg" : accessible ? "text-primary" : "text-subtle")} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-body-md text-body">
                          {String(li + 1).padStart(2, "0")}. {lesson.title}
                        </span>
                        {lesson.isFreePreview && !enrolled && <span className="rounded-full bg-success-bg px-2 text-caption-sm font-semibold text-success-fg">Free preview</span>}
                        {accessible && (
                          <Link href={`/courses/${course.id}/learn/${lesson.id}`} className="text-caption-md font-semibold text-primary hover:underline">
                            {enrolled ? "Open" : "Preview"}
                            <span className="sr-only">: {lesson.title}</span>
                          </Link>
                        )}
                        <span className="w-12 text-right text-caption-md text-muted tabular-nums">{formatDuration(lesson.durationSec)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
