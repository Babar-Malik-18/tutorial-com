"use client";

import { useId } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

const control = "h-10 rounded-control border border-line bg-surface px-3 text-body-md text-ink focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none";

/**
 * One row of list filters above a table: a search box and any number of dropdowns, with a result count and "Clear".
 * search: { value, onChange, label, placeholder }; filters: [{ id, label, value, onChange, options: [{ value, label }] }].
 * Every control has a visible or screen-reader label.
 */
export function FilterBar({ search, filters = [], shown, total, className }) {
  const id = useId();
  const active = Boolean(search?.value) || filters.some((f) => f.value !== (f.options[0]?.value ?? ""));
  const clear = () => {
    search?.onChange("");
    filters.forEach((f) => f.onChange(f.options[0]?.value ?? ""));
  };
  return (
    <div role="search" className={cn("mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end", className)}>
      {search && (
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:min-w-56">
          <label htmlFor={`${id}-q`} className="text-caption-md font-medium text-muted">
            {search.label ?? "Search"}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input id={`${id}-q`} type="search" value={search.value} onChange={(e) => search.onChange(e.target.value)} placeholder={search.placeholder} className={cn(control, "w-full pl-9")} />
          </div>
        </div>
      )}
      {filters.map((f) => (
        <div key={f.id} className="flex flex-col gap-1">
          <label htmlFor={`${id}-${f.id}`} className="text-caption-md font-medium text-muted">
            {f.label}
          </label>
          <select id={`${id}-${f.id}`} value={f.value} onChange={(e) => f.onChange(e.target.value)} className={cn(control, "pr-8")}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="flex h-10 items-center gap-3 text-caption-md text-muted">
        {total !== undefined && (
          <span aria-live="polite">
            {shown === total ? `${total} ${total === 1 ? "result" : "results"}` : `${shown} of ${total}`}
          </span>
        )}
        {active && (
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
            <X className="size-3.5" aria-hidden="true" /> Clear
          </button>
        )}
      </div>
    </div>
  );
}

/** Case-insensitive: every word typed must be in one of the given fields, in any order ("alan python" finds Alan's Python course). */
export const matchesText = (query, ...fields) => {
  const texts = fields.map((f) => String(f ?? "").toLowerCase());
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => texts.some((text) => text.includes(word)));
};
