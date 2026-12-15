"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Previous / next paging with a "Showing 1–10 of 34" summary. Renders nothing when everything fits on one page.
 * `page` is zero-based; the caller keeps it in state so the same control serves tables, lists and charts.
 */
export function Pagination({ page, pageSize, total, onPage, label = "Pages", className }) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const first = page * pageSize + 1;
  const last = Math.min(total, first + pageSize - 1);
  const step = "inline-flex size-8 items-center justify-center rounded-control border border-line bg-surface text-body transition-colors hover:bg-page disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label={label} className={cn("flex items-center justify-between gap-3 text-caption-md text-muted", className)}>
      <p aria-live="polite">
        Showing <span className="font-semibold text-ink">{first}–{last}</span> of <span className="font-semibold text-ink">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button type="button" className={step} onClick={(e) => onPage(page - 1, e.currentTarget)} disabled={page === 0} aria-label="Previous page">
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
        <span>
          Page {page + 1} of {pages}
        </span>
        <button type="button" className={step} onClick={(e) => onPage(page + 1, e.currentTarget)} disabled={page >= pages - 1} aria-label="Next page">
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

/** Keeps a page number valid as the list grows or shrinks (a filter, a deletion), so a table never shows an empty page. */
export function usePage(total, pageSize) {
  const [page, setPage] = useState(0);
  const last = Math.max(0, Math.ceil(total / pageSize) - 1);
  return [Math.min(page, last), setPage];
}

/**
 * Pages any list (owner's request, 2026-12-15): `shown` is the current page; spread `pager` into <Pagination>. When
 * `resetKey` changes (a tab or filter), it starts again at page one. Changing page scrolls the list's top into view.
 */
export function usePaged(items, pageSize, resetKey = null) {
  const [state, setState] = useState({ key: resetKey, page: 0 });
  const last = Math.max(0, Math.ceil(items.length / pageSize) - 1);
  const page = Math.min(state.key === resetKey ? state.page : 0, last);
  const onPage = (next, anchor) => {
    setState({ key: resetKey, page: next });
    anchor?.closest?.("[data-paged]")?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };
  return { page, shown: items.slice(page * pageSize, page * pageSize + pageSize), pager: { page, pageSize, total: items.length, onPage } };
}

/**
 * Data table. columns: [{ key, header, render?, className? }]. Scrolls horizontally on small screens.
 * Long lists are paged (`pageSize`, 10 by default); pass `pageSize={0}` to show every row.
 */
export function DataTable({ columns, rows, caption, empty = "Nothing to show.", pageSize = 10 }) {
  const paged = pageSize > 0 && rows.length > pageSize;
  const [page, setPage] = usePage(rows.length, pageSize || 1);
  const shown = paged ? rows.slice(page * pageSize, page * pageSize + pageSize) : rows;
  return (
    <div className="relative min-w-0 overflow-hidden rounded-card border border-line bg-surface">
      <div role="region" aria-label={caption} tabIndex={0} className="overflow-x-auto rounded-card">
        <table className="w-full min-w-[640px] text-left text-body-md">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line bg-page">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 py-3 text-caption-md font-semibold tracking-wide text-muted uppercase", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {shown.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-muted">
                  {empty}
                </td>
              </tr>
            ) : (
              shown.map((row) => (
                <tr key={row.id} className="hover:bg-page">
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-4 py-3 align-middle text-body", c.className)}>
                      {c.render ? c.render(row) : row[c.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {paged && <Pagination page={page} pageSize={pageSize} total={rows.length} onPage={setPage} label={caption ? `${caption} pages` : undefined} className="border-t border-line px-4 py-3" />}
    </div>
  );
}
