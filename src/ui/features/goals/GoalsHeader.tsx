import { ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import { formatRatioToPercent } from "@/shared/formatters";
import { SectionHelpLink } from "@/ui/components/SectionHelpLink";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export interface GoalsHeaderProps {
  selectedYear: number;
  onSelectYear: (year: number) => void;
  isLoading: boolean;
  monthsElapsed: number | undefined;
  expectedPaceRatio: number | undefined;
  onOpenCreate: () => void;
}

export function GoalsHeader({
  selectedYear,
  onSelectYear,
  isLoading,
  monthsElapsed,
  expectedPaceRatio,
  onOpenCreate,
}: GoalsHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">
            Objetivos y Previsiones
          </h1>
          <SectionHelpLink sectionId="goals" />
        </div>

        <div className="inline-flex items-center gap-1 rounded-control border border-border bg-surface p-1 shadow-card">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Año anterior"
            disabled={selectedYear <= MIN_YEAR}
            onClick={() => onSelectYear(Math.max(MIN_YEAR, selectedYear - 1))}
            className="h-7 w-7 text-ink-secondary hover:text-ink-primary"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <span className="min-w-[52px] select-none px-1.5 text-center text-[13px] font-semibold tabular-nums text-ink-primary">
            {selectedYear}
          </span>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Año siguiente"
            disabled={selectedYear >= MAX_YEAR}
            onClick={() => onSelectYear(Math.min(MAX_YEAR, selectedYear + 1))}
            className="h-7 w-7 text-ink-secondary hover:text-ink-primary"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {isLoading ? (
          <Skeleton className="h-7 w-56 rounded-full" />
        ) : (
          monthsElapsed !== undefined &&
          expectedPaceRatio !== undefined && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-medium tabular-nums text-brand">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              Mes {monthsElapsed} de 12 ·{" "}
              {formatRatioToPercent(expectedPaceRatio)} del año transcurrido
            </span>
          )
        )}
      </div>

      <Button type="button" onClick={onOpenCreate}>
        <Plus className="h-4 w-4" />
        Nuevo objetivo
      </Button>
    </header>
  );
}
