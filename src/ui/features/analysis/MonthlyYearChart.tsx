import { BarChart3, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MonthlyCellDto } from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent, formatDecimalPrice } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import { getReturnToneClass } from "@/ui/components/domain/historical/historical-utils";
import {
  formatMonthYearLabel,
  getMonthlyReturnOriginLabel,
  MONTH_SHORT_LABELS,
} from "@/ui/features/analysis/utils";
import { cn } from "@/ui/lib/utils";

type MonthlyChartMode = "return" | "price";

export interface MonthlyYearTooltipContentProps {
  active?: boolean | undefined;
  cell?: MonthlyCellDto | undefined;
}

export function MonthlyYearTooltipContent({
  active,
  cell,
}: MonthlyYearTooltipContentProps) {
  if (!active || cell === undefined) {
    return null;
  }

  const originLabel = getMonthlyReturnOriginLabel(cell);
  const toneColor =
    cell.effectiveReturnBps === null
      ? "var(--color-ink-muted)"
      : cell.effectiveReturnBps > 0
        ? "var(--color-positive)"
        : cell.effectiveReturnBps < 0
          ? "var(--color-negative)"
          : "var(--color-ink-secondary)";

  return (
    <ChartTooltip
      title={formatMonthYearLabel(cell.yearMonth)}
      items={[
        {
          label: "Variación mensual",
          value: formatBpsToPercent(cell.effectiveReturnBps, { showSign: true }),
          color: toneColor,
          valueClassName: getReturnToneClass(cell.effectiveReturnBps),
        },
        {
          label: "Precio cierre (Último)",
          value: formatDecimalPrice(cell.closePrice),
          color: "var(--color-brand)",
          valueClassName:
            cell.closePrice !== null ? "text-ink-primary" : "text-ink-muted",
        },
        {
          label: "Origen",
          value: originLabel,
          valueClassName: "text-ink-secondary font-medium",
        },
      ]}
    />
  );
}

interface MonthlyChartDatum {
  readonly month: number;
  readonly monthShort: string;
  readonly effectiveReturnBps: number | null;
  readonly pricePlotValue: number | null;
  readonly cell: MonthlyCellDto;
}

function getBarColor(bps: number | null): string {
  if (bps === null) {
    return "transparent";
  }
  if (bps > 0) {
    return "var(--color-positive)";
  }
  if (bps < 0) {
    return "var(--color-negative)";
  }
  return "var(--color-ink-muted)";
}

function formatAxisPrice(value: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  return new Intl.NumberFormat("es-ES", {
    maximumFractionDigits: 2,
  }).format(value);
}

interface MonthlyYearNavigatorProps {
  availableYears: readonly number[];
  selectedYear: number | null;
  onSelectYear: (year: number) => void;
}

function MonthlyYearNavigator({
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

  const chartData = useMemo<MonthlyChartDatum[]>(() => {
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
  }, [series, selectedYear]);

  const cellByMonthShort = useMemo(() => {
    const map = new Map<string, MonthlyCellDto>();
    for (const item of chartData) {
      map.set(item.monthShort, item.cell);
    }
    return map;
  }, [chartData]);

  const hasAnyReturn = useMemo(
    () => chartData.some((item) => item.effectiveReturnBps !== null),
    [chartData],
  );

  const hasAnyPrice = useMemo(
    () => chartData.some((item) => item.pricePlotValue !== null),
    [chartData],
  );

  const missingReturnMonths = useMemo(
    () =>
      chartData
        .filter((item) => item.effectiveReturnBps === null)
        .map((item) => item.monthShort),
    [chartData],
  );

  const missingPriceMonths = useMemo(
    () =>
      chartData
        .filter((item) => item.pricePlotValue === null)
        .map((item) => item.monthShort),
    [chartData],
  );

  const title =
    selectedYear !== null
      ? `Detalle mensual · ${selectedYear}`
      : "Detalle mensual";

  const subtitle =
    mode === "return"
      ? "Variación mensual (%) respecto al mes anterior"
      : "Precio de cierre mensual (Último)";

  const isModeEmpty =
    !isLoading &&
    error === null &&
    (selectedYear === null ||
      (mode === "return" ? !hasAnyReturn : !hasAnyPrice));

  const activeMissingMonths =
    mode === "return" ? missingReturnMonths : missingPriceMonths;

  const headerControls =
    !isLoading && error === null && availableYears.length > 0 ? (
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <MonthlyYearNavigator
          availableYears={availableYears}
          selectedYear={selectedYear}
          onSelectYear={onSelectYear}
        />

        <div
          role="group"
          aria-label="Modo de visualización de la gráfica mensual"
          className="inline-flex items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          <button
            type="button"
            aria-pressed={mode === "return"}
            onClick={() => setMode("return")}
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
            onClick={() => setMode("price")}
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
            ? {
                action: {
                  label: "Importar CSV",
                  onClick: onImportCsv,
                },
              }
            : {})}
          className="border-0 py-8 shadow-none"
        />
      }
    >
      <div className="space-y-3">
        <div className="h-72 w-full">
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            initialDimension={{ width: 640, height: 288 }}
          >
            {mode === "return" ? (
              <BarChart
                data={chartData}
                margin={{ top: 14, right: 8, bottom: 0, left: 0 }}
                barCategoryGap="28%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-border)"
                  strokeDasharray="3 3"
                />
                <ReferenceLine y={0} stroke="var(--color-border-strong)" />
                <XAxis
                  dataKey="monthShort"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(value: number) =>
                    formatBpsToPercent(value, { showSign: true, decimals: 0 })
                  }
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                  width={54}
                />
                <Tooltip
                  cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
                  content={(tooltipProps) => {
                    const labelKey =
                      tooltipProps.label !== undefined
                        ? String(tooltipProps.label)
                        : "";
                    return (
                      <MonthlyYearTooltipContent
                        active={tooltipProps.active}
                        cell={cellByMonthShort.get(labelKey)}
                      />
                    );
                  }}
                />
                <Bar
                  dataKey="effectiveReturnBps"
                  name="Variación mensual"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.monthShort}
                      fill={getBarColor(entry.effectiveReturnBps)}
                    />
                  ))}
                </Bar>
                {chartData
                  .filter((entry) => entry.effectiveReturnBps === null)
                  .map((entry) => (
                    <ReferenceDot
                      key={`nd-${entry.monthShort}`}
                      x={entry.monthShort}
                      y={0}
                      r={0}
                      ifOverflow="extendDomain"
                      label={{
                        value: "N/D",
                        position: "top",
                        fill: "var(--color-ink-muted)",
                        fontSize: 11,
                      }}
                    />
                  ))}
              </BarChart>
            ) : (
              <LineChart
                data={chartData}
                margin={{ top: 14, right: 12, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-border)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="monthShort"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tickFormatter={(value: number) => formatAxisPrice(value)}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                  width={62}
                />
                <Tooltip
                  content={(tooltipProps) => {
                    const labelKey =
                      tooltipProps.label !== undefined
                        ? String(tooltipProps.label)
                        : "";
                    return (
                      <MonthlyYearTooltipContent
                        active={tooltipProps.active}
                        cell={cellByMonthShort.get(labelKey)}
                      />
                    );
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="pricePlotValue"
                  name="Precio cierre (Último)"
                  stroke="var(--color-brand)"
                  strokeWidth={2.25}
                  connectNulls={false}
                  dot={{ r: 3.5, fill: "var(--color-brand)", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>

        {activeMissingMonths.length > 0 && activeMissingMonths.length < 12 && (
          <p className="text-right text-xs text-ink-muted">
            Sin dato (N/D) en: {activeMissingMonths.join(", ")}
          </p>
        )}
      </div>
    </ChartCard>
  );
}
