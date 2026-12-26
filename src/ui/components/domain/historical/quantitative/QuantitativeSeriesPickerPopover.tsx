import { Plus } from "lucide-react";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { MAX_QUANTITATIVE_CHART_SERIES } from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

export interface QuantitativeSeriesPickerPopoverProps {
  readonly eligibleRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedSet: ReadonlySet<string>;
  readonly selectedCount: number;
  readonly benchmarkInstrumentId: string | null;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly onToggle: (instrumentId: string) => void;
}

export function QuantitativeSeriesPickerPopover({
  eligibleRows,
  selectedSet,
  selectedCount,
  benchmarkInstrumentId,
  colorByInstrumentId,
  onToggle,
}: QuantitativeSeriesPickerPopoverProps) {
  if (eligibleRows.length <= 1) {
    return null;
  }

  const isAtLimit = selectedCount >= MAX_QUANTITATIVE_CHART_SERIES;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 rounded-full border-action/25 bg-action-soft/40 px-3 text-xs font-medium text-brand hover:bg-action-soft/70"
        >
          <Plus className="h-3 w-3" />
          <span>
            Elegir ({selectedCount}/{MAX_QUANTITATIVE_CHART_SERIES})
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <div className="space-y-2.5">
          <div className="border-b border-border pb-2">
            <p className="text-xs font-semibold text-ink-primary">
              Series mensuales ({selectedCount}/{MAX_QUANTITATIVE_CHART_SERIES})
            </p>
            <p className="text-[11px] text-ink-muted">
              {isAtLimit
                ? `Límite de ${MAX_QUANTITATIVE_CHART_SERIES} series alcanzado. Quita una para añadir otra.`
                : `Selecciona hasta ${MAX_QUANTITATIVE_CHART_SERIES} instrumentos con serie mensual.`}
            </p>
          </div>

          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {eligibleRows.map((row) => {
              const checked = selectedSet.has(row.instrument.id);
              const disabled = !checked && isAtLimit;
              const color =
                colorByInstrumentId.get(row.instrument.id) ??
                "var(--color-series-1)";
              const isSelectedBenchmark =
                row.instrument.id === benchmarkInstrumentId;

              return (
                <label
                  key={row.instrument.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-xs transition-colors",
                    disabled
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer hover:bg-surface-hover",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onToggle(row.instrument.id)}
                    className="h-3.5 w-3.5 rounded border-border accent-brand"
                  />
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="flex-1 truncate text-ink-primary">
                    {row.instrument.name}
                  </span>
                  {isSelectedBenchmark && (
                    <Badge variant="brand" className="text-[10px]">
                      BM
                    </Badge>
                  )}
                </label>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
