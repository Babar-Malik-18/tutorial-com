"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, PlayCircle, Search, User } from "lucide-react";
import { useSearchSuggestions } from "@/lib/hooks";
import { cn } from "@/lib/cn";
import { SEARCH_MAX } from "@/lib/search";

const KINDS = {
  course: { icon: BookOpen, label: "Course", href: (id) => `/courses/${encodeURIComponent(id)}` },
  video: { icon: PlayCircle, label: "Video", href: (id) => `/videos/${encodeURIComponent(id)}` },
  tutor: { icon: User, label: "Tutor", href: (id) => `/tutors/${encodeURIComponent(id)}` },
};

/**
 * The header search box (M8-FE-1) with suggestions as the visitor types: matching courses, videos and tutors.
 * A combobox: arrow keys move through the list, Enter opens the highlighted item or searches, Escape closes it.
 */
export function HeaderSearch() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = useSearchSuggestions(text);
  const shown = open ? suggestions.filter((s) => KINDS[s.kind]) : [];

  const go = (href) => {
    setOpen(false);
    setActive(-1);
    router.push(href);
  };
  const onSubmit = (event) => {
    event.preventDefault();
    const picked = shown[active];
    if (picked) return go(KINDS[picked.kind].href(picked.id));
    const q = text.trim();
    go(q ? `/explore?q=${encodeURIComponent(q)}` : "/explore");
  };
  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!shown.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    const step = event.key === "ArrowDown" ? 1 : -1;
    // -1 is the text box itself: moving past either end of the list returns there.
    setActive((index) => {
      const next = index + step;
      if (next >= shown.length) return -1;
      return next < -1 ? shown.length - 1 : next;
    });
  };

  return (
    <form role="search" onSubmit={onSubmit} className="relative mx-auto hidden w-full max-w-xl md:block">
      <label htmlFor="header-search" className="sr-only">
        Search courses, videos and tutors
      </label>
      <div className="flex h-10 items-center rounded-full border border-line bg-page pr-1 pl-4 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
        <Search className="size-4 text-muted" aria-hidden="true" />
        <input
          id="header-search"
          name="q"
          type="search"
          autoComplete="off"
          maxLength={SEARCH_MAX}
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls="header-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={shown[active] ? `header-suggestion-${active}` : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder="Search courses, videos and tutors…"
          className="h-full flex-1 bg-transparent px-3 text-body-md text-ink outline-none placeholder:text-subtle"
        />
        <button type="submit" className="h-8 rounded-full bg-neutral-bg px-4 text-body-md font-medium text-ink hover:bg-line">
          Search
        </button>
      </div>
      {shown.length > 0 && (
        <ul id="header-suggestions" role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-12 z-40 overflow-hidden rounded-card border border-line bg-surface py-1 shadow-card-hover">
          {shown.map((s, index) => {
            const { icon: Icon, label, href } = KINDS[s.kind];
            return (
              <li
                key={`${s.kind}-${s.id}`}
                id={`header-suggestion-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()} // keep focus in the box until the click lands
                onClick={() => go(href(s.id))}
                onMouseEnter={() => setActive(index)}
                className={cn("flex cursor-pointer items-center gap-3 px-4 py-2 text-body-md text-ink", index === active && "bg-neutral-bg")}
              >
                <span className={cn("inline-flex size-8 shrink-0 items-center justify-center text-muted", s.kind === "tutor" ? "rounded-full bg-primary/10 text-primary" : "rounded-control bg-neutral-bg")}>
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{s.title}</span>
                  {s.subtitle && <span className="block truncate text-caption-md text-muted">{s.kind === "tutor" ? s.subtitle : `by ${s.subtitle}`}</span>}
                </span>
                <span className="text-caption-md text-muted">{label}</span>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}
