import type { GoalStatus } from "@/shared/contracts/enums.contract";
import { formatRatioToPercent } from "@/shared/formatters";
import { cn } from "@/ui/lib/utils";

const STATUS_FILL_CLASSES: Record<GoalStatus, string> = {
  completed: "bg-positive",
  ahead: "bg-positive",
  on_track: "bg-brand",
  behind: "bg-warning",
  warning: "bg-warning",
  exceeded: "bg-negative",
};

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}

export interface ProgressBarWithPaceProps {
  progressRatio: number;
  expectedPaceRatio: number;
  status: GoalStatus;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function ProgressBarWithPace({
  progressRatio,
  expectedPaceRatio,
  status,
  compact = false,
  ariaLabel = "Progreso del objetivo",
  className,
}: ProgressBarWithPaceProps) {
  const safeProgress = Number.isFinite(progressRatio) ? progressRatio : 0;
  const clampedProgressPercent = clampRatio(safeProgress) * 100;
  const ariaValueNow = Math.round(clampedProgressPercent);
  const formattedProgress = formatRatioToPercent(safeProgress);

  const clampedPace = clampRatio(expectedPaceRatio);
  const pacePercent = clampedPace * 100;
  const formattedPace = formatRatioToPercent(clampedPace);
  const showPaceMarker = clampedPace > 0;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={ariaValueNow}
      aria-valuetext={formattedProgress}
      className={cn(
        "relative flex w-full items-center",
        compact ? "py-1" : "py-1.5",
        className,
      )}
    >
      <div
        data-testid="progress-track"
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-surface-subtle",
          compact ? "h-1.5" : "h-2.5",
        )}
      >
        <div
          data-testid="progress-fill"
          style={{ width: `${clampedProgressPercent}%` }}
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-out",
            STATUS_FILL_CLASSES[status],
          )}
        />
      </div>

      {showPaceMarker && (
        <span
          data-testid="pace-marker"
          title={`Ritmo esperado: ${formattedPace}`}
          aria-label={`Ritmo esperado: ${formattedPace}`}
          style={{ left: `${pacePercent}%` }}
          className={cn(
            "pointer-events-auto absolute top-1/2 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-primary/80",
            compact ? "h-3" : "h-4",
          )}
        />
      )}
    </div>
  );
}
