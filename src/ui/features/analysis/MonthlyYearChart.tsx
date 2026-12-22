import { BarChart3 } from "lucide-react";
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
import {
  formatMonthYearLabel,
  getMonthlyReturnOriginLabel,
  getReturnToneClass,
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
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div
          role="group"
          aria-label="Seleccionar año mensual"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-control border border-border bg-surface-subtle p-0.5"
        >
          {availableYears.map((year) => {
            const active = year === selectedYear;
            return (
              <button
                key={year}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectYear(year)}
                className={cn(
                  "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
                  active
                    ? "bg-brand text-white shadow-card"
                    : "text-ink-secondary hover:text-ink-primary",
                )}
              >
                {year}
              </button>
            );
          })}
        </div>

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
