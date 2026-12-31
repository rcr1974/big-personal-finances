import { BarChart3, RotateCcw } from "lucide-react";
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
import { formatBpsToPercent } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";
import {
  BarSeriesPickerPopover,
  HistoricalSeriesChip,
} from "@/ui/components/domain/historical/AnnualChartSeriesControls";
import {
  getReturnToneClass,
  type HistoricalComparisonRowLike,
  MAX_BAR_CHART_INSTRUMENTS,
  reconcileBarSelection,
  resolveInitialBarSelection,
} from "@/ui/components/domain/historical/historical-utils";
import { Badge } from "@/ui/components/ui/badge";

export interface AnnualBarTooltipContentProps {
  active?: boolean | undefined;
  label?: string | number | undefined;
  rows: readonly HistoricalComparisonRowLike[];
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
    <ChartTooltip title={yearKey} subtitle="Rentabilidad anual" items={items} />
  );
}

export interface AnnualComparisonBarChartProps {
  years: readonly number[];
  rows: readonly HistoricalComparisonRowLike[];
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
      const entries = new Map<string, number | null>();
      const yearKey = String(year);
      for (const row of selectedRows) {
        entries.set(row.instrument.id, row.cellsByYear[yearKey]?.returnBps ?? null);
      }
      return { ...Object.fromEntries(entries), year };
    });
  }, [years, selectedRows]);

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
          {selectedRows.map((row) => (
            <HistoricalSeriesChip
              key={row.instrument.id}
              name={row.instrument.name}
              isBenchmark={row.instrument.isBenchmark}
              color={
                colorByInstrumentId.get(row.instrument.id) ??
                "var(--color-series-1)"
              }
              benchmarkSuffix="(Referencia)"
              removeActionLabel={`Quitar ${row.instrument.name}`}
              onRemove={() => handleRemove(row.instrument.id)}
            />
          ))}

          <BarSeriesPickerPopover
            rows={rows}
            selectedSet={selectedSet}
            selectedCount={selectedRows.length}
            maxInstruments={MAX_BAR_CHART_INSTRUMENTS}
            colorByInstrumentId={colorByInstrumentId}
            onToggle={handleToggle}
          />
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
