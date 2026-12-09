"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";

const controlBase =
  "w-full rounded-control border bg-surface px-3 text-body-md text-ink placeholder:text-subtle transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:bg-page";

function FieldWrapper({ id, label, hint, error, required, children, className }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={id} className="text-body-md font-medium text-ink">
          {label}
          {required && <span className="text-danger"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-caption-md font-medium text-danger-fg" role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-caption-md text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function describedBy(id, error, hint) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

/** Labelled text input with hint/error text. type="password" gets a show/hide toggle. */
export function TextField({ label, hint, error, required, className, type = "text", id: idProp, ...props }) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="relative">
        <input
          id={id}
          type={isPassword && reveal ? "text" : type}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(id, error, hint)}
          className={cn(controlBase, "h-10", error ? "border-danger" : "border-line focus:border-primary", isPassword && "pr-10")}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted hover:text-ink"
            aria-label={reveal ? "Hide password" : "Show password"}
          >
            {reveal ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        )}
      </div>
    </FieldWrapper>
  );
}

export function SelectField({ label, hint, error, required, className, options, id: idProp, ...props }) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldWrapper id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy(id, error, hint)}
        className={cn(controlBase, "h-10 pr-8", error ? "border-danger" : "border-line focus:border-primary")}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  );
}

export function Checkbox({ label, error, id: idProp, className, ...props }) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="flex items-start gap-2">
        <input
          id={id}
          type="checkbox"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-4 rounded border-line accent-primary"
          {...props}
        />
        <label htmlFor={id} className="text-body-md text-body">
          {label}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-caption-md font-medium text-danger-fg" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
