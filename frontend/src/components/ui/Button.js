import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

const variants = {
  primary: "bg-primary text-white hover:bg-primary-hover disabled:bg-primary/50",
  secondary: "border border-line bg-surface text-ink hover:bg-page disabled:text-subtle",
  ghost: "text-body hover:bg-neutral-bg hover:text-ink disabled:text-subtle",
  danger: "bg-danger text-white hover:bg-danger-fg disabled:bg-danger/50",
  white: "bg-white text-navy hover:bg-primary-soft",
  ai: "bg-ai-gradient text-white hover:opacity-95 disabled:opacity-60",
  "outline-light": "border border-white/40 bg-white/10 text-white hover:bg-white/20",
};

const sizes = {
  sm: "h-8 px-3 text-body-md gap-1.5",
  md: "h-10 px-4 text-body-md gap-2",
  lg: "h-12 px-6 text-body-lg gap-2",
  icon: "h-10 w-10 justify-center",
};

/**
 * Button: renders a <Link> when `href` is given, otherwise a <button>.
 * `loading` disables the button and shows a spinner.
 */
export function Button({ variant = "primary", size = "md", href, loading = false, className, children, type = "button", disabled, ...props }) {
  const classes = cn(
    "inline-flex shrink-0 items-center justify-center rounded-control font-semibold transition-colors disabled:cursor-not-allowed",
    variants[variant],
    sizes[size],
    className,
  );
  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
