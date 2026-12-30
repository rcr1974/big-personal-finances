import { formatBpsToPercent } from "@/shared/formatters/percent";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { cn } from "@/ui/lib/utils";
import type { XRayEditorMetrics } from "./xray-editor.types";

export interface XRayHoldingsSummaryCardProps {
  readonly metrics: XRayEditorMetrics;
  readonly onToggleQuickPaste: () => void;
  readonly onApplySingleAsset100: () => void;
}

export function XRayHoldingsSummaryCard({
  metrics,
  onToggleQuickPaste,
  onApplySingleAsset100,
}: XRayHoldingsSummaryCardProps) {
  const progressPercent = Math.min(
    100,
    Math.round(metrics.totalHoldingsWeightBps / 100),
  );

  return (
    <div className="space-y-3 rounded-card border border-border bg-surface-subtle/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13px] text-ink-primary">
          <span className="font-medium">Peso total registrado: </span>
          <span
            className={cn(
              "font-semibold tabular-nums",
              metrics.hasHoldingsOverflow
                ? "text-negative"
                : "text-ink-primary",
            )}
          >
            {formatBpsToPercent(metrics.totalHoldingsWeightBps)} / 100,00%
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge variant="neutral" className="tabular-nums">
            {metrics.yahooCount} Yahoo
          </Badge>
          <Badge variant="brand" className="tabular-nums">
            {metrics.manualCount} Manuales
          </Badge>
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            metrics.hasHoldingsOverflow ? "bg-negative" : "bg-action",
          )}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <p className="text-[12px] text-ink-secondary">
        Las posiciones manuales prevalecen y no se borran al actualizar desde
        Yahoo.
      </p>

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onToggleQuickPaste}
        >
          Pegado rápido (CSV/texto)
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onApplySingleAsset100}
        >
          100% este valor
        </Button>
      </div>
    </div>
  );
}
