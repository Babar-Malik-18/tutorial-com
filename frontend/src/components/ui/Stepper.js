import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/** Wizard progress indicator. steps: string[]; current: zero-based index. */
export function Stepper({ steps, current, className }) {
  return (
    <ol className={cn("flex flex-wrap items-center gap-x-2 gap-y-2", className)} aria-label="Progress">
      {steps.map((label, i) => {
        const done = i < current;
        return (
          <li key={label} aria-current={i === current ? "step" : undefined} className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full text-caption-md font-semibold",
                done ? "bg-primary text-white" : i === current ? "border-2 border-primary text-primary" : "border border-line text-muted",
              )}
            >
              {done ? <Check className="size-4" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn("text-body-md", i === current ? "font-semibold text-ink" : "text-muted")}>{label}</span>
            {i < steps.length - 1 && <span className="mx-1 hidden h-px w-6 bg-line sm:block" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}
