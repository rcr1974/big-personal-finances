import { RotateCcw, SlidersHorizontal } from "lucide-react";
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { MAX_CORRELATION_INSTRUMENTS } from "@/ui/components/domain/historical/quantitative/correlation-heatmap.helpers";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

export interface CorrelationInstrumentPickerProps {
  readonly eligibleRows: readonly InstrumentQuantitativeRowDto[];
  readonly selectedSet: ReadonlySet<string>;
  readonly benchmarkInstrumentId: string | null;
  readonly isCustomized: boolean;
  readonly onToggle: (instrumentId: string) => void;
  readonly onRestoreDefaults: () => void;
}

export function CorrelationInstrumentPicker({
  eligibleRows,
  selectedSet,
  benchmarkInstrumentId,
  isCustomized,
  onToggle,
  onRestoreDefaults,
}: CorrelationInstrumentPickerProps) {
  const selectedCount = selectedSet.size;
  const isAtLimit = selectedCount >= MAX_CORRELATION_INSTRUMENTS;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 gap-1.5 px-3 text-xs font-medium tabular-nums"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-ink-secondary" />
          <span>
            Instrumentos ({selectedCount} de {MAX_CORRELATION_INSTRUMENTS})
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2 border-b border-border pb-2">
            <div>
              <p className="text-xs font-semibold text-ink-primary">
                Instrumentos en matriz ({selectedCount}/
                {MAX_CORRELATION_INSTRUMENTS})
              </p>
              <p className="text-[11px] text-ink-muted">
                {isAtLimit
                  ? `Límite de ${MAX_CORRELATION_INSTRUMENTS} instrumentos alcanzado.`
                  : `Selecciona hasta ${MAX_CORRELATION_INSTRUMENTS} instrumentos con serie mensual.`}
              </p>
            </div>
            {isCustomized && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRestoreDefaults}
                className="h-6 px-2 text-[11px] text-brand"
              >
                <RotateCcw className="h-3 w-3" />
                Restaurar
              </Button>
            )}
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {eligibleRows.map((row) => {
              const checked = selectedSet.has(row.instrument.id);
              const disabled = !checked && isAtLimit;
              const isBm = row.instrument.id === benchmarkInstrumentId;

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
                  <span className="flex-1 truncate text-ink-primary">
                    {row.instrument.name}
                  </span>
                  {isBm && (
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
