import Link from "next/link";
import { cn } from "@/lib/cn";

/** Card: bordered surface with no shadow at rest (design system). */
export function Card({ as: Tag = "div", className, children, ...props }) {
  return (
    <Tag className={cn("rounded-card border border-line bg-surface", className)} {...props}>
      {children}
    </Tag>
  );
}

const tones = {
  info: "bg-info-bg text-info-fg",
  success: "bg-success-bg text-success-fg",
  caution: "bg-caution-bg text-caution-fg",
  warning: "bg-warning-bg text-warning-fg",
  danger: "bg-danger-bg text-danger-fg",
  severe: "bg-severe-bg text-severe-fg",
  neutral: "bg-neutral-bg text-neutral-fg",
  brand: "bg-primary text-white",
};

export function Badge({ tone = "neutral", className, children }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-caption-md font-semibold whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Content status → label and tone (canonical vocabulary, DOC-23b). */
const STATUS = {
  Draft: ["Draft", "neutral"],
  Preparing: ["Preparing subtitles", "info"], // submitted; the Admin sees it when its subtitles are ready
  Submitted: ["Pending forwarding", "warning"],
  WithChecker: ["With checker", "info"],
  AwaitingAdmin: ["Awaiting admin decision", "warning"],
  Published: ["Published", "success"],
  Rejected: ["Returned", "danger"],
  Removed: ["Removed", "neutral"],
};

export function StatusPill({ status, preparing = false }) {
  const [label, tone] = STATUS[preparing ? "Preparing" : status] ?? [status, "neutral"];
  return <Badge tone={tone}>{label}</Badge>;
}

export function ProgressBar({ value, label, className, size = "md" }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("w-full overflow-hidden rounded-full bg-neutral-bg", size === "sm" ? "h-1.5" : "h-2", className)}
    >
      <div className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-success-fg" : "bg-primary")} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** `tone="light"` is for dark backgrounds. */
export function Avatar({ name, size = "md", tone = "primary", className, src }) {
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const sizes = { sm: "size-8 text-caption-md", md: "size-10 text-body-md", lg: "size-14 text-headline-sm", xl: "size-24 text-headline-lg" };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- profile pictures are user-provided data URLs
    return <img src={src} alt="" className={cn("shrink-0 rounded-full object-cover", sizes[size].split(" ")[0], className)} />;
  }
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", tone === "light" ? "bg-white text-navy" : "bg-primary text-white", sizes[size], className)}>
      {initials}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn("flex flex-col items-center rounded-card border border-dashed border-line bg-surface px-6 py-12 text-center", className)}>
      {Icon && (
        <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      )}
      <h2 className="text-headline-sm">{title}</h2>
      {description && <p className="mt-1 max-w-md text-body-md text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** One number with its label. With `href` the whole card opens the list behind the number. */
export function KpiCard({ icon: Icon, label, value, hint, href }) {
  return (
    <Card className={cn("p-5", href && "relative transition-shadow hover:shadow-card-hover")}>
      <div className="flex items-center justify-between">
        <p className="text-body-md font-medium text-muted">
          {href ? (
            <Link href={href} className="after:absolute after:inset-0 after:rounded-card hover:text-ink focus-visible:text-ink focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary">
              {label}
            </Link>
          ) : (
            label
          )}
        </p>
        {Icon && (
          <span className="flex size-9 items-center justify-center rounded-control bg-primary-soft text-primary">
            <Icon className="size-5" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2 text-headline-lg">{value}</p>
      {hint && <p className="mt-1 text-caption-md text-muted">{hint}</p>}
    </Card>
  );
}

export function Skeleton({ className }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-control bg-neutral-bg", className)} />;
}

const alertTones = {
  info: "border-info-fg/20 bg-info-bg text-info-fg",
  success: "border-success-fg/20 bg-success-bg text-success-fg",
  warning: "border-warning-fg/20 bg-warning-bg text-warning-fg",
  danger: "border-danger-fg/20 bg-danger-bg text-danger-fg",
};

export function Alert({ tone = "info", title, children, className }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-control border px-4 py-3 text-body-md", alertTones[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-0.5" : undefined}>{children}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-headline-lg">{title}</h1>
        {description && <p className="mt-1 text-body-md text-muted">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
