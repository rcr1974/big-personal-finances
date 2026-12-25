import { BarChart3 } from "lucide-react";
import { useMemo, useState } from "react";
import type { MonthlyCellDto } from "@/shared/contracts/instruments.contract";
import { ChartCard } from "@/ui/components/ChartCard";
import { EmptyState } from "@/ui/components/EmptyState";
import { MONTH_SHORT_LABELS } from "@/ui/components/domain/historical/historical-utils";
import {
  type MonthlyChartDatum,
  MonthlyPriceLineCanvas,
  MonthlyReturnBarCanvas,
} from "@/ui/components/domain/historical/MonthlyYearChartCanvas";
import { MonthlyYearNavigator } from "@/ui/components/domain/historical/MonthlyYearNavigator";
import { cn } from "@/ui/lib/utils";

export {
  MonthlyYearTooltipContent,
  type MonthlyYearTooltipContentProps,
} from "@/ui/components/domain/historical/MonthlyYearChartCanvas";

type MonthlyChartMode = "return" | "price";

function buildMonthlyChartData(
  series: readonly MonthlyCellDto[],
  selectedYear: number | null,
): MonthlyChartDatum[] {
  const cellByMonth = new Map<number, MonthlyCellDto>();
  for (const cell of series) {
    cellByMonth.set(cell.month, cell);
  }

  const fallbackYear = selectedYear ?? new Date().getFullYear();

  return MONTH_SHORT_LABELS.map((monthShort, index) => {
    const month = index + 1;
    const cell: MonthlyCellDto = cellByMonth.get(month) ?? {
      month,
      yearMonth: `${fallbackYear}-${String(month).padStart(2, "0")}`,
      closePrice: null,
      storedReturnBps: null,
      effectiveReturnBps: null,
      returnOrigin: "missing",
      source: null,
    };
    const numericPrice =
      cell.closePrice !== null && Number.isFinite(Number(cell.closePrice))
        ? Number(cell.closePrice)
        : null;
    return {
      month,
      monthShort,
      effectiveReturnBps: cell.effectiveReturnBps,
      pricePlotValue: numericPrice,
      cell,
    };
  });
}

function MonthlyModeToggle({
  mode,
  onChange,
}: {
  mode: MonthlyChartMode;
  onChange: (nextMode: MonthlyChartMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Modo de visualización de la gráfica mensual"
      className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
    >
      <button
        type="button"
        aria-pressed={mode === "return"}
        onClick={() => onChange("return")}
        className={cn(
          "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
          mode === "return"
            ? "bg-brand text-white shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Variación (%)
      </button>
      <button
        type="button"
        aria-pressed={mode === "price"}
        onClick={() => onChange("price")}
        className={cn(
          "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
          mode === "price"
            ? "bg-brand text-white shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Precio cierre (Último)
      </button>
    </div>
  );
}

export interface MonthlyYearChartProps {
  availableYears: readonly number[];
  selectedYear: number | null;
  series: readonly MonthlyCellDto[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectYear: (year: number) => void;
  onImportCsv?: () => void;
}

export function MonthlyYearChart({
  availableYears,
  selectedYear,
  series,
  isLoading,
  error = null,
  onRetry,
  onSelectYear,
  onImportCsv,
}: MonthlyYearChartProps) {
  const [mode, setMode] = useState<MonthlyChartMode>("return");

  const chartData = useMemo(
    () => buildMonthlyChartData(series, selectedYear),
    [series, selectedYear],
  );

  const cellByMonthShort = useMemo(() => {
    const map = new Map<string, MonthlyCellDto>();
    for (const item of chartData) {
      map.set(item.monthShort, item.cell);
    }
    return map;
  }, [chartData]);

  const missingMonths = useMemo(() => {
    return chartData
      .filter((item) =>
        mode === "return"
          ? item.effectiveReturnBps === null
          : item.pricePlotValue === null,
      )
      .map((item) => item.monthShort);
  }, [chartData, mode]);

  const hasDataForMode = missingMonths.length < chartData.length;
  const isModeEmpty =
    !isLoading && error === null && (selectedYear === null || !hasDataForMode);

  const title =
    selectedYear !== null
      ? `Detalle mensual · ${selectedYear}`
      : "Detalle mensual";

  const subtitle =
    mode === "return"
      ? "Variación mensual (%) respecto al mes anterior"
      : "Precio de cierre mensual (Último)";

  const headerControls =
    !isLoading && error === null && availableYears.length > 0 ? (
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <MonthlyYearNavigator
          availableYears={availableYears}
          selectedYear={selectedYear}
          onSelectYear={onSelectYear}
        />
        <MonthlyModeToggle mode={mode} onChange={setMode} />
      </div>
    ) : undefined;

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      headerAction={headerControls}
      heightClass={isLoading ? "h-72" : "h-auto"}
      isLoading={isLoading}
      error={error}
      {...(onRetry !== undefined ? { onRetry } : {})}
      isEmpty={isModeEmpty}
      emptyState={
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title={
            selectedYear === null
              ? "Sin datos mensuales disponibles"
              : mode === "return"
                ? `Sin datos mensuales registrados en ${selectedYear}`
                : `Sin precios de cierre registrados en ${selectedYear}`
          }
          description={
            mode === "return"
              ? "Este año no tiene variaciones mensuales registradas o derivables desde precios contiguos. Importa un CSV o edita manualmente."
              : "Este año no tiene precios de cierre (Último). Cambia a Variación (%) o añade precios desde el drawer o mediante CSV."
          }
          {...(onImportCsv !== undefined
            ? { action: { label: "Importar CSV", onClick: onImportCsv } }
            : {})}
          className="border-0 py-8 shadow-none"
        />
      }
    >
      <div className="space-y-3">
        <div className="h-72 w-full">
          {mode === "return" ? (
            <MonthlyReturnBarCanvas
              chartData={chartData}
              cellByMonthShort={cellByMonthShort}
            />
          ) : (
            <MonthlyPriceLineCanvas
              chartData={chartData}
              cellByMonthShort={cellByMonthShort}
            />
          )}
        </div>

        {missingMonths.length > 0 && missingMonths.length < 12 && (
          <p className="text-right text-xs text-ink-muted">
            Sin dato (N/D) en: {missingMonths.join(", ")}
          </p>
        )}
      </div>
    </ChartCard>
  );
}
