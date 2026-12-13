"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/** Accessible tab list (controlled). `tabs`: [{ id, label, count? }] */
export function Tabs({ tabs, value, onChange, label, className }) {
  const onKeyDown = (event) => {
    const index = tabs.findIndex((t) => t.id === value);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    onChange(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn("flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line", className)}>
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-body-md font-semibold whitespace-nowrap transition-colors",
              selected ? "border-primary text-primary" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={cn("rounded-full px-2 text-caption-md", selected ? "bg-primary-soft" : "bg-neutral-bg")}>{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Filter chip (toggle button). */
export function Chip({ selected, children, className, ...props }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "h-9 shrink-0 rounded-full border px-4 text-body-md font-medium transition-colors",
        selected ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:bg-neutral-bg",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/**
 * Modal built on the native <dialog> element: focus trapping, Escape to close
 * and the backdrop come from the browser.
 */
const MODAL_WIDTHS = { md: "max-w-[480px]", lg: "max-w-[720px]", xl: "max-w-[960px]" };

export function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      aria-labelledby="modal-title"
      className={`m-auto w-[calc(100%-2rem)] ${MODAL_WIDTHS[size] ?? MODAL_WIDTHS.md} rounded-card border border-line bg-surface p-0 text-body shadow-overlay backdrop:bg-ink/45 backdrop:backdrop-blur-sm`}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="modal-title" className="text-headline-sm">
                {title}
              </h2>
              {description && <p className="mt-1 text-body-md text-muted">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="rounded-control p-1 text-muted hover:bg-neutral-bg hover:text-ink" aria-label="Close dialog">
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-5">{children}</div>
          {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
