import { LineChart as LineChartIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBpsToPercent } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";
import {
  HiddenLineSeriesPopover,
  HistoricalSeriesChip,
} from "@/ui/components/domain/historical/AnnualChartSeriesControls";
import {
  formatBase100Value,
  getReturnToneClass,
  type HistoricalComparisonRowLike,
} from "@/ui/components/domain/historical/historical-utils";
import { cn } from "@/ui/lib/utils";

export type LineChartMode = "return_pct" | "base100";

export interface AnnualLineTooltipContentProps {
  active?: boolean | undefined;
  label?: string | number | undefined;
  mode: LineChartMode;
  rows: readonly HistoricalComparisonRowLike[];
  colorByInstrumentId: ReadonlyMap<string, string>;
}

export function AnnualLineTooltipContent({
  active,
  label,
  mode,
  rows,
  colorByInstrumentId,
}: AnnualLineTooltipContentProps) {
  if (!active || label === undefined || rows.length === 0) {
    return null;
  }

  const yearKey = String(label);
  const items = rows.map((row) => {
    const color =
      colorByInstrumentId.get(row.instrument.id) ?? "var(--color-brand)";

    if (mode === "return_pct") {
      const bps = row.cellsByYear[yearKey]?.returnBps ?? null;
      return {
        label: row.instrument.name,
        value: formatBpsToPercent(bps, { showSign: true }),
        color,
        valueClassName: getReturnToneClass(bps),
      };
    }

    const baseVal = row.base100ByYear[yearKey] ?? null;
    return {
      label: row.instrument.name,
      value: formatBase100Value(baseVal),
      color,
      valueClassName: baseVal === null ? "text-ink-muted" : "text-ink-primary",
    };
  });

  return (
    <ChartTooltip
      title={yearKey}
      subtitle={
        mode === "return_pct" ? "Rentabilidad anual (%)" : "Base 100 acumulada"
      }
      items={items}
    />
  );
}

function LineChartModeToggle({
  mode,
  onChange,
}: {
  mode: LineChartMode;
  onChange: (nextMode: LineChartMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Modo de la gráfica de líneas"
      className="inline-flex items-center rounded-control border border-border bg-surface-subtle p-0.5"
    >
      <button
        type="button"
        aria-pressed={mode === "return_pct"}
        onClick={() => onChange("return_pct")}
        className={cn(
          "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
          mode === "return_pct"
            ? "bg-brand text-white shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Rentabilidad anual (%)
      </button>
      <button
        type="button"
        aria-pressed={mode === "base100"}
        onClick={() => onChange("base100")}
        className={cn(
          "cursor-pointer rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
          mode === "base100"
            ? "bg-brand text-white shadow-card"
            : "text-ink-secondary hover:text-ink-primary",
        )}
      >
        Base 100 acumulada
      </button>
    </div>
  );
}

export interface AnnualComparisonLineChartProps {
  years: readonly number[];
  rows: readonly HistoricalComparisonRowLike[];
  colorByInstrumentId: ReadonlyMap<string, string>;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

type LineChartDatum = {
  year: number;
  [instrumentId: string]: number | null;
};

export function AnnualComparisonLineChart({
  years,
  rows,
  colorByInstrumentId,
  isLoading,
  error = null,
  onRetry,
}: AnnualComparisonLineChartProps) {
  const [mode, setMode] = useState<LineChartMode>("return_pct");
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);

  useEffect(() => {
    const validIds = new Set(rows.map((row) => row.instrument.id));
    setHiddenIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [rows]);

  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const visibleRows = useMemo(
    () => rows.filter((row) => !hiddenSet.has(row.instrument.id)),
    [rows, hiddenSet],
  );
  const hiddenRows = useMemo(
    () => rows.filter((row) => hiddenSet.has(row.instrument.id)),
    [rows, hiddenSet],
  );

  const chartData = useMemo<LineChartDatum[]>(() => {
    return years.map((year) => {
      const entries = new Map<string, number | null>();
      const yearKey = String(year);
      for (const row of visibleRows) {
        entries.set(
          row.instrument.id,
          mode === "return_pct"
            ? (row.cellsByYear[yearKey]?.returnBps ?? null)
            : (row.base100ByYear[yearKey] ?? null),
        );
      }
      return { ...Object.fromEntries(entries), year };
    });
  }, [years, visibleRows, mode]);

  function handleHide(instrumentId: string) {
    setHiddenIds((prev) =>
      prev.includes(instrumentId) ? prev : [...prev, instrumentId],
    );
  }

  function handleShow(instrumentId: string) {
    setHiddenIds((prev) => prev.filter((id) => id !== instrumentId));
  }

  function handleShowAll() {
    setHiddenIds([]);
  }

  return (
    <ChartCard
      title="Evolución anual multi-instrumento"
      headerAction={<LineChartModeToggle mode={mode} onChange={setMode} />}
      heightClass={isLoading ? "h-72" : "h-auto"}
      isLoading={isLoading}
      error={error}
      {...(onRetry !== undefined ? { onRetry } : {})}
      isEmpty={!isLoading && error === null && years.length === 0}
      emptyState={
        <EmptyState
          icon={<LineChartIcon className="h-5 w-5" />}
          title="Sin evolución anual en el rango seleccionado"
          description="Amplía el rango de años o registra rentabilidades anuales para visualizar las curvas."
          className="border-0 py-8 shadow-none"
        />
      }
    >
      <div className="space-y-4">
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Series visibles en la gráfica de líneas"
        >
          {visibleRows.map((row) => (
            <HistoricalSeriesChip
              key={row.instrument.id}
              name={row.instrument.name}
              isBenchmark={row.instrument.isBenchmark}
              color={
                colorByInstrumentId.get(row.instrument.id) ??
                "var(--color-series-1)"
              }
              benchmarkSuffix="(Ref.)"
              benchmarkChipClassName="border-brand/25 bg-brand-soft/70 text-brand"
              indicatorVariant={row.instrument.isBenchmark ? "line" : "dot"}
              removeActionLabel={`Ocultar ${row.instrument.name}`}
              onRemove={() => handleHide(row.instrument.id)}
            />
          ))}

          <HiddenLineSeriesPopover
            hiddenRows={hiddenRows}
            colorByInstrumentId={colorByInstrumentId}
            onShow={handleShow}
            onShowAll={handleShowAll}
          />
        </div>

        {visibleRows.length === 0 ? (
          <EmptyState
            icon={<LineChartIcon className="h-5 w-5" />}
            title="Todas las series están ocultas"
            description="Activa uno o más instrumentos para visualizar su evolución anual."
            action={{ label: "Mostrar todos", onClick: handleShowAll }}
            className="border-0 py-8 shadow-none"
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 640, height: 288 }}
            >
              <LineChart
                data={chartData}
                margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-border)"
                  strokeDasharray="3 3"
                />
                <ReferenceLine
                  y={mode === "return_pct" ? 0 : 100}
                  stroke="var(--color-border-strong)"
                />
                <XAxis
                  dataKey="year"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(value: number) =>
                    mode === "return_pct"
                      ? formatBpsToPercent(value, {
                          showSign: true,
                          decimals: 0,
                        })
                      : String(Math.round(value))
                  }
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
                  width={54}
                />
                <Tooltip
                  cursor={{
                    stroke: "var(--color-border-strong)",
                    strokeWidth: 1,
                  }}
                  content={(tooltipProps) => (
                    <AnnualLineTooltipContent
                      active={tooltipProps.active}
                      label={tooltipProps.label}
                      mode={mode}
                      rows={visibleRows}
                      colorByInstrumentId={colorByInstrumentId}
                    />
                  )}
                />
                {visibleRows.map((row) => {
                  const color =
                    colorByInstrumentId.get(row.instrument.id) ??
                    "var(--color-series-1)";
                  const isBenchmark = row.instrument.isBenchmark;
                  return (
                    <Line
                      key={row.instrument.id}
                      type="monotone"
                      dataKey={row.instrument.id}
                      name={row.instrument.name}
                      stroke={color}
                      strokeWidth={isBenchmark ? 2.5 : 1.75}
                      connectNulls={false}
                      dot={{
                        r: isBenchmark ? 3 : 2.5,
                        fill: color,
                        strokeWidth: 0,
                      }}
                      activeDot={{
                        r: isBenchmark ? 5 : 4,
                        fill: color,
                        stroke: "var(--color-surface)",
                        strokeWidth: 2,
                      }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
