"use client";

import { useState } from "react";
import { formatCount } from "@/lib/format";
import { Pagination, usePage } from "@/components/ui/Table";

const TABLE_PAGE = 7; // one week per page, newest first

const dayLabel = (day, opts = { month: "short", day: "numeric" }) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en", { ...opts, timeZone: "UTC" });

/** A round axis top above the busiest day, so the gridlines fall on whole numbers. */
function niceMax(max) {
  if (max <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s * 4 >= max);
  return step * 4;
}

/**
 * Views per day for the last 30 days (M9-FE-2): one series, so one color and no legend. Each day is a bar anchored to the
 * baseline; hovering or focusing a day shows its date and count, and the same figures are available as a table.
 */
export function ViewsChart({ days, title = "Views per day", one = "view", many = "views" }) {
  const [active, setActive] = useState(null);
  const total = days.reduce((n, d) => n + d.views, 0);
  const top = niceMax(Math.max(...days.map((d) => d.views)));
  const ticks = [top, top / 2, 0];
  const shown = active === null ? null : days[active];
  const newestFirst = days.slice().reverse();
  const [page, setPage] = usePage(newestFirst.length, TABLE_PAGE);

  return (
    <figure className="m-0">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-body-md font-semibold text-ink">{title}</span>
        <span className="text-caption-md text-muted">
          <span className="font-semibold text-ink">{formatCount(total)}</span> in the last {days.length} days
        </span>
      </figcaption>

      <div className="relative mt-4 flex h-44 gap-2" onMouseLeave={() => setActive(null)}>
        <div className="flex w-8 shrink-0 flex-col justify-between text-right text-caption-md text-muted" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
              {formatCount(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {/* Recessive gridlines: top, middle and the baseline. */}
          {ticks.map((t) => (
            <div key={t} className={t === 0 ? "absolute inset-x-0 bottom-0 border-t border-line" : "absolute inset-x-0 border-t border-dashed border-line/70"} style={t === 0 ? undefined : { top: `${(1 - t / top) * 100}%` }} aria-hidden="true" />
          ))}
          <ol className="absolute inset-0 flex items-end gap-0.5" aria-label={title}>
            {days.map((d, i) => (
              <li
                key={d.day}
                tabIndex={0}
                aria-label={`${dayLabel(d.day)}: ${d.views} ${d.views === 1 ? one : many}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="group flex h-full flex-1 cursor-default items-end rounded-sm focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
              >
                <span
                  className={`block w-full rounded-t-[4px] transition-colors ${active === i ? "bg-primary-hover" : "bg-primary"}`}
                  style={{ height: d.views ? `${Math.max(2, (d.views / top) * 100)}%` : 0 }}
                />
              </li>
            ))}
          </ol>
          {shown && (
            <div
              role="status"
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-caption-md whitespace-nowrap shadow-card-hover"
              style={{ left: `${((active + 0.5) / days.length) * 100}%` }}
            >
              <span className="text-muted">{dayLabel(shown.day, { weekday: "short", month: "short", day: "numeric" })}</span>{" "}
              <span className="font-semibold text-ink">
                {formatCount(shown.views)} {shown.views === 1 ? one : many}
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="mt-1.5 ml-10 flex justify-between text-caption-md text-muted" aria-hidden="true">
        <span>{dayLabel(days[0].day)}</span>
        <span>{dayLabel(days[Math.floor(days.length / 2)].day)}</span>
        <span>{dayLabel(days.at(-1).day)}</span>
      </div>

      <details className="mt-3 text-body-md">
        <summary className="cursor-pointer text-caption-md font-medium text-primary">Show as a table</summary>
        <table className="mt-2 w-full max-w-sm text-left text-caption-md">
          <thead>
            <tr className="border-b border-line text-muted">
              <th className="py-1 font-medium">Day</th>
              <th className="py-1 text-right font-medium capitalize">{many}</th>
            </tr>
          </thead>
          <tbody>
            {newestFirst.slice(page * TABLE_PAGE, page * TABLE_PAGE + TABLE_PAGE).map((d) => (
              <tr key={d.day} className="border-b border-line/60">
                <td className="py-1">{dayLabel(d.day, { weekday: "short", month: "short", day: "numeric" })}</td>
                <td className="py-1 text-right tabular-nums">{d.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={page} pageSize={TABLE_PAGE} total={newestFirst.length} onPage={setPage} label={`${title} pages`} className="mt-2 max-w-sm" />
      </details>
    </figure>
  );
}

export const RANGES = [7, 30, 90];

/** Chooses how many days of views to show (M9-FE-2): a small segmented control, one choice at a time. */
export function RangePicker({ value, onChange, className = "" }) {
  return (
    <div role="radiogroup" aria-label="Date range" className={`inline-flex rounded-control border border-line bg-page p-0.5 ${className}`}>
      {RANGES.map((days) => (
        <button
          key={days}
          type="button"
          role="radio"
          aria-checked={value === days}
          onClick={() => onChange(days)}
          className={`rounded-[8px] px-3 py-1 text-caption-md font-semibold transition-colors ${value === days ? "bg-surface text-ink shadow-card-hover" : "text-muted hover:text-ink"}`}
        >
          {days} days
        </button>
      ))}
    </div>
  );
}
