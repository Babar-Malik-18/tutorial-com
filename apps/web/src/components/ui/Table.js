import { cn } from "@/lib/cn";

/**
 * Simple data table. columns: [{ key, header, render?, className? }].
 * Scrolls horizontally on small screens.
 */
export function DataTable({ columns, rows, caption, empty = "Nothing to show." }) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className="relative overflow-x-auto rounded-card border border-line bg-surface">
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
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-muted">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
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
  );
}
