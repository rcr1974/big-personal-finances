import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { cn } from "@/ui/lib/utils";

export interface MonthlyYearNavigatorProps {
  availableYears: readonly number[];
  selectedYear: number | null;
  onSelectYear: (year: number) => void;
}

export function MonthlyYearNavigator({
  availableYears,
  selectedYear,
  onSelectYear,
}: MonthlyYearNavigatorProps) {
  const [open, setOpen] = useState(false);

  const sortedYearsDesc = useMemo(
    () => Array.from(new Set(availableYears)).sort((a, b) => b - a),
    [availableYears],
  );

  const currentIndex =
    selectedYear !== null ? sortedYearsDesc.indexOf(selectedYear) : -1;

  const previousYear =
    currentIndex >= 0 ? (sortedYearsDesc[currentIndex + 1] ?? null) : null;
  const nextYear =
    currentIndex > 0 ? (sortedYearsDesc[currentIndex - 1] ?? null) : null;

  const yearsCountLabel =
    sortedYearsDesc.length === 1
      ? "1 año"
      : `${sortedYearsDesc.length} años`;

  return (
    <div
      role="group"
      aria-label="Navegador de año mensual"
      className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Año anterior"
        disabled={previousYear === null}
        onClick={() => {
          if (previousYear !== null) {
            onSelectYear(previousYear);
          }
        }}
        className="h-7 w-7 rounded-[6px] text-ink-secondary hover:bg-surface hover:text-ink-primary"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </Button>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={
              selectedYear !== null
                ? `Seleccionar año mensual (actual: ${selectedYear})`
                : "Seleccionar año mensual"
            }
            className="inline-flex h-7 min-w-[74px] cursor-pointer items-center justify-center gap-1 rounded-[6px] bg-surface px-2.5 text-xs font-semibold tabular-nums text-ink-primary shadow-card transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            <span>{selectedYear ?? "—"}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 p-3">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-border pb-2">
            <span className="text-xs font-semibold text-ink-primary">
              Años disponibles
            </span>
            <span className="text-[11px] font-medium tabular-nums text-ink-muted">
              {yearsCountLabel}
            </span>
          </div>
          <div className="grid max-h-56 grid-cols-4 gap-1 overflow-y-auto pr-0.5">
            {sortedYearsDesc.map((year) => {
              const active = year === selectedYear;
              return (
                <button
                  key={year}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onSelectYear(year);
                    setOpen(false);
                  }}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-2 py-1.5 text-center text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                    active
                      ? "bg-brand text-white shadow-card"
                      : "text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary",
                  )}
                >
                  {year}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Año siguiente"
        disabled={nextYear === null}
        onClick={() => {
          if (nextYear !== null) {
            onSelectYear(nextYear);
          }
        }}
        className="h-7 w-7 rounded-[6px] text-ink-secondary hover:bg-surface hover:text-ink-primary"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
