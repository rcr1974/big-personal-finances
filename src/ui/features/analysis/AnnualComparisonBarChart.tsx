import { BarChart3, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InstrumentComparisonRowDto } from "@/shared/contracts/instruments.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/ui/components/ui/popover";
import {
  getReturnToneClass,
  MAX_BAR_CHART_INSTRUMENTS,
  reconcileBarSelection,
  resolveInitialBarSelection,
} from "@/ui/features/analysis/utils";
import { cn } from "@/ui/lib/utils";

export interface AnnualBarTooltipContentProps {
  active?: boolean | undefined;
  label?: string | number | undefined;
  rows: readonly InstrumentComparisonRowDto[];
  colorByInstrumentId: ReadonlyMap<string, string>;
}

export function AnnualBarTooltipContent({
  active,
  label,
  rows,
  colorByInstrumentId,
}: AnnualBarTooltipContentProps) {
  if (!active || label === undefined || rows.length === 0) {
    return null;
  }

  const yearKey = String(label);
  const items = rows.map((row) => {
    const bps = row.cellsByYear[yearKey]?.returnBps ?? null;
    return {
      label: row.instrument.name,
      value: formatBpsToPercent(bps, { showSign: true }),
      color: colorByInstrumentId.get(row.instrument.id) ?? "var(--color-brand)",
      valueClassName: getReturnToneClass(bps),
    };
  });

  return (
    <ChartTooltip
      title={yearKey}
      subtitle="Rentabilidad anual"
      items={items}
    />
  );
}

export interface AnnualComparisonBarChartProps {
  years: readonly number[];
  rows: readonly InstrumentComparisonRowDto[];
  colorByInstrumentId: ReadonlyMap<string, string>;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

type BarChartDatum = {
  year: number;
  [instrumentId: string]: number | null;
};

export function AnnualComparisonBarChart({
  years,
  rows,
  colorByInstrumentId,
  isLoading,
  error = null,
  onRetry,
}: AnnualComparisonBarChartProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    resolveInitialBarSelection(rows, MAX_BAR_CHART_INSTRUMENTS),
  );
  const [hasUserCustomized, setHasUserCustomized] = useState(false);

  useEffect(() => {
    setSelectedIds((prev) =>
      reconcileBarSelection(
        prev,
        rows,
        hasUserCustomized,
        MAX_BAR_CHART_INSTRUMENTS,
      ),
    );
  }, [rows, hasUserCustomized]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedRows = useMemo(
    () => rows.filter((row) => selectedSet.has(row.instrument.id)),
    [rows, selectedSet],
  );

  const chartData = useMemo<BarChartDatum[]>(() => {
    return years.map((year) => {
      const point: BarChartDatum = { year };
      const yearKey = String(year);
      for (const row of selectedRows) {
        point[row.instrument.id] = row.cellsByYear[yearKey]?.returnBps ?? null;
      }
      return point;
    });
  }, [years, selectedRows]);

  const isAtLimit = selectedRows.length >= MAX_BAR_CHART_INSTRUMENTS;

  function handleRemove(instrumentId: string) {
    setHasUserCustomized(true);
    setSelectedIds((prev) => prev.filter((id) => id !== instrumentId));
  }

  function handleToggle(instrumentId: string) {
    setHasUserCustomized(true);
    setSelectedIds((prev) => {
      if (prev.includes(instrumentId)) {
        return prev.filter((id) => id !== instrumentId);
      }
      if (prev.length >= MAX_BAR_CHART_INSTRUMENTS) {
        return prev;
      }
      return [...prev, instrumentId];
    });
  }

  function handleRestoreDefaults() {
    setHasUserCustomized(false);
    setSelectedIds(resolveInitialBarSelection(rows, MAX_BAR_CHART_INSTRUMENTS));
  }

  return (
    <ChartCard
      title="Rentabilidad anual comparada"
      headerAction={
        <Badge variant="neutral" className="font-medium">
          Máx. {MAX_BAR_CHART_INSTRUMENTS} instrumentos
        </Badge>
      }
      heightClass={isLoading ? "h-72" : "h-auto"}
      isLoading={isLoading}
      error={error}
      {...(onRetry !== undefined ? { onRetry } : {})}
      isEmpty={!isLoading && error === null && years.length === 0}
      emptyState={
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Sin datos anuales en el rango seleccionado"
          description="Amplía el rango de años o registra rentabilidades anuales para comparar instrumentos."
          className="border-0 py-8 shadow-none"
        />
      }
    >
      <div className="space-y-4">
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Instrumentos seleccionados en la gráfica de barras"
        >
          {selectedRows.map((row) => {
            const color =
              colorByInstrumentId.get(row.instrument.id) ??
              "var(--color-series-1)";
            const chipLabel = row.instrument.isBenchmark
              ? `${row.instrument.name} (Referencia)`
              : row.instrument.name;
            return (
              <span
                key={row.instrument.id}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  row.instrument.isBenchmark
                    ? "border-brand/25 bg-brand-soft/60 text-brand"
                    : "border-border bg-surface text-ink-primary",
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="max-w-[220px] truncate">{chipLabel}</span>
                <button
                  type="button"
                  aria-label={`Quitar ${row.instrument.name}`}
                  onClick={() => handleRemove(row.instrument.id)}
                  className="ml-0.5 inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}

          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 rounded-full px-3 text-xs font-medium text-brand border-action/25 bg-action-soft/40 hover:bg-action-soft/70"
              >
                <Plus className="h-3 w-3" />
                <span>
                  + Elegir ({selectedRows.length}/{MAX_BAR_CHART_INSTRUMENTS})
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-80 p-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                  <div>
                    <p className="text-xs font-semibold text-ink-primary">
                      Elegir instrumentos ({selectedRows.length}/
                      {MAX_BAR_CHART_INSTRUMENTS})
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {isAtLimit
                        ? "Límite de 5 alcanzado. Quita uno para añadir otro."
                        : "Selecciona hasta 5 instrumentos para comparar en barras."}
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
                          onChange={() => handleToggle(row.instrument.id)}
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
        </div>

        {selectedRows.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Ningún instrumento seleccionado"
            description="Selecciona hasta 5 instrumentos para comparar sus rentabilidades anuales."
            action={{
              label: "Restaurar selección",
              onClick: handleRestoreDefaults,
            }}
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
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                barCategoryGap="22%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--color-border)"
                  strokeDasharray="3 3"
                />
                <ReferenceLine y={0} stroke="var(--color-border-strong)" />
                <XAxis
                  dataKey="year"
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
                  content={(tooltipProps) => (
                    <AnnualBarTooltipContent
                      active={tooltipProps.active}
                      label={tooltipProps.label}
                      rows={selectedRows}
                      colorByInstrumentId={colorByInstrumentId}
                    />
                  )}
                />
                {selectedRows.map((row) => (
                  <Bar
                    key={row.instrument.id}
                    dataKey={row.instrument.id}
                    name={row.instrument.name}
                    fill={
                      colorByInstrumentId.get(row.instrument.id) ??
                      "var(--color-series-1)"
                    }
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {hasUserCustomized && selectedRows.length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink-primary"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Restaurar selección por defecto</span>
            </button>
          </div>
        )}
      </div>
    </ChartCard>
  );
}
