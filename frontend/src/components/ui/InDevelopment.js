import { Info } from "lucide-react";
import { FEATURES, isSimulated } from "@/lib/features";
import { cn } from "@/lib/cn";

/** Small contextual notice for a feature that is not backed by a real service yet. Renders nothing once it is. */
export function InDevelopment({ feature, className }) {
  if (!isSimulated(feature)) return null;
  return (
    <p role="note" className={cn("flex items-start gap-2 rounded-control border border-line bg-neutral-bg px-3 py-2 text-caption-md text-body", className)}>
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>
        <strong className="font-semibold text-body">In development:</strong> {FEATURES[feature]}
      </span>
    </p>
  );
}
