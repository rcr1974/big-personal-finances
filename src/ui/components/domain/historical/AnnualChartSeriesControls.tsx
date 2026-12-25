import { Eye, Plus, X } from "lucide-react";
import type { HistoricalComparisonRowLike } from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

export interface HistoricalSeriesChipProps {
  name: string;
  isBenchmark: boolean;
  color: string;
  benchmarkSuffix: string;
  removeActionLabel: string;
  benchmarkChipClassName?: string;
  indicatorVariant?: "dot" | "line";
  onRemove: () => void;
}

export function HistoricalSeriesChip({
  name,
  isBenchmark,
  color,
  benchmarkSuffix,
  removeActionLabel,
  benchmarkChipClassName = "border-brand/25 bg-brand-soft/60 text-brand",
  indicatorVariant = "dot",
  onRemove,
}: HistoricalSeriesChipProps) {
  const chipLabel = isBenchmark ? `${name} ${benchmarkSuffix}` : name;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        isBenchmark
          ? benchmarkChipClassName
          : "border-border bg-surface text-ink-primary",
      )}
    >
      {indicatorVariant === "line" ? (
        <span
          aria-hidden="true"
          className="h-0.5 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
      )}
      <span className="max-w-[220px] truncate">{chipLabel}</span>
      <button
        type="button"
        aria-label={removeActionLabel}
        onClick={onRemove}
        className="ml-0.5 inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

export interface BarSeriesPickerPopoverProps {
  rows: readonly HistoricalComparisonRowLike[];
  selectedSet: ReadonlySet<string>;
  selectedCount: number;
  maxInstruments: number;
  colorByInstrumentId: ReadonlyMap<string, string>;
  onToggle: (instrumentId: string) => void;
}

export function BarSeriesPickerPopover({
  rows,
  selectedSet,
  selectedCount,
  maxInstruments,
  colorByInstrumentId,
  onToggle,
}: BarSeriesPickerPopoverProps) {
  const isAtLimit = selectedCount >= maxInstruments;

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
            Elegir ({selectedCount}/{maxInstruments})
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
            <div>
              <p className="text-xs font-semibold text-ink-primary">
                Elegir instrumentos ({selectedCount}/{maxInstruments})
              </p>
              <p className="text-[11px] text-ink-muted">
                {isAtLimit
                  ? `Límite de ${maxInstruments} alcanzado. Quita uno para añadir otro.`
                  : `Selecciona hasta ${maxInstruments} instrumentos para comparar en barras.`}
              </p>
            </div>
          </div>

          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {rows.map((row) => {
              const checked = selectedSet.has(row.instrument.id);
              const disabled = !checked && isAtLimit;
              const color =
                colorByInstrumentId.get(row.instrument.id) ??
                "var(--color-series-1)";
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
                  {row.instrument.isBenchmark && (
                    <Badge variant="brand" className="text-[10px]">
                      Ref.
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

export interface HiddenLineSeriesPopoverProps {
  hiddenRows: readonly HistoricalComparisonRowLike[];
  colorByInstrumentId: ReadonlyMap<string, string>;
  onShow: (instrumentId: string) => void;
  onShowAll: () => void;
}

export function HiddenLineSeriesPopover({
  hiddenRows,
  colorByInstrumentId,
  onShow,
  onShowAll,
}: HiddenLineSeriesPopoverProps) {
  if (hiddenRows.length === 0) {
    return null;
  }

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
          <span>Mostrar ocultos ({hiddenRows.length})</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
            <p className="text-xs font-semibold text-ink-primary">
              Series ocultas ({hiddenRows.length})
            </p>
            <button
              type="button"
              onClick={onShowAll}
              className="cursor-pointer text-xs font-medium text-action hover:underline"
            >
              Mostrar todos
            </button>
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {hiddenRows.map((row) => {
              const color =
                colorByInstrumentId.get(row.instrument.id) ??
                "var(--color-series-1)";
              return (
                <button
                  key={row.instrument.id}
                  type="button"
                  onClick={() => onShow(row.instrument.id)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs text-ink-primary transition-colors hover:bg-surface-hover"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate">{row.instrument.name}</span>
                  </span>
                  <Eye className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                </button>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
