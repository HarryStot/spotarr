import { RefractStatus } from "@spotarr/contract";
import { Clapperboard } from "lucide-react";
import { REFRACT_LABELS } from "../lib/refract";

const COLORS: Record<RefractStatus, string> = {
  [RefractStatus.UNSPECIFIED]: "bg-text/8 text-text",
  [RefractStatus.PLANNED]: "bg-status-requested/12 text-status-requested",
  [RefractStatus.IN_PROGRESS]: "bg-status-requested/12 text-status-requested",
  [RefractStatus.UP_TO_DATE]: "bg-status-added/12 text-status-added",
  [RefractStatus.COMPLETED]: "bg-status-added/12 text-status-added",
  [RefractStatus.ON_HOLD]: "bg-text/8 text-text",
  [RefractStatus.DROPPED]: "bg-text/8 text-text",
};

// Where a title stands on Refract, e.g. "Watched"; or, for several titles, `label`.
export function RefractBadge({ status, label }: { status: RefractStatus; label?: string }) {
  return (
    <span
      title="On Refract"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${COLORS[status]}`}
    >
      <Clapperboard aria-hidden className="size-3.5" />
      {label ?? REFRACT_LABELS[status]}
      {!label && <span className="sr-only"> on Refract</span>}
    </span>
  );
}
