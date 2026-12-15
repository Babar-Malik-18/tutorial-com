"use client";

import { ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";

/** "Title, Thumbnail and 2 more": a one-line summary of an edit for tables (owner's request, 2026-12-15). */
export function changeHeadline(changes = []) {
  const labels = [...new Set(changes.map((c) => c.label))];
  if (!labels.length) return "No changes yet";
  return labels.length > 3 ? `${labels.slice(0, 3).join(", ")} and ${labels.length - 3} more` : labels.join(", ");
}

function Thumb({ value, label }) {
  const src = value ? api.uploads.thumbnailSrc({ thumbnail: value, status: "Draft" }) : null;
  return (
    <figure className="flex flex-col gap-1">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed-in media URL, not a static asset
        <img src={src} alt={`${label} thumbnail`} className="aspect-video w-36 rounded-thumb border border-line object-cover" />
      ) : (
        <span className="grid aspect-video w-36 place-items-center rounded-thumb border border-dashed border-line text-caption-md text-muted">No thumbnail</span>
      )}
      <figcaption className="text-caption-md text-muted">{label}</figcaption>
    </figure>
  );
}

function Values({ change }) {
  if (change.kind === "thumbnail") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Thumb value={change.before} label="Before" />
        <ArrowRight className="size-4 text-muted" aria-hidden="true" />
        <Thumb value={change.after} label="After" />
      </div>
    );
  }
  const show = (v) => (change.kind === "money" ? formatPrice(v ?? 0) : change.kind === "category" ? (api.catalog.getCategory(v)?.name ?? v ?? "None") : v || "None");
  return (
    <p className="flex flex-wrap items-center gap-2 text-body-md">
      {change.before !== null && (
        <span className="text-muted line-through">
          <span className="sr-only">Before: </span>
          {show(change.before)}
        </span>
      )}
      {change.before !== null && change.after !== null && <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden="true" />}
      {change.after !== null && (
        <span className="text-ink">
          <span className="sr-only">After: </span>
          {show(change.after)}
        </span>
      )}
    </p>
  );
}

/** Every change of an edit, old value struck through and the new value beside it; thumbnails side by side. */
export function ChangeSummary({ changes = [], className }) {
  if (!changes.length) return <p className={cn("text-body-md text-muted", className)}>Nothing has changed yet.</p>;
  return (
    <ul aria-label="What changed" className={cn("divide-y divide-line rounded-control border border-line", className)}>
      {changes.map((c, i) => (
        <li key={`${c.field}-${i}`} className="grid gap-1 p-3 sm:grid-cols-[11rem_1fr] sm:gap-3">
          <span className="text-body-md font-semibold text-ink">{c.label}</span>
          <Values change={c} />
        </li>
      ))}
    </ul>
  );
}
