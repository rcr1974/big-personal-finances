import { TrendingDown } from "lucide-react";
import { type ReactNode, useMemo } from "react";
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
import type { InstrumentQuantitativeRowDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent, formatYearMonthLong } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";
import { formatQuantitativeTickMonth } from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

interface DrawdownDatum {
  yearMonth: string;
  [instrumentId: string]: string | number | null;
}

function UnderwaterTooltipContent({
  active,
  label,
  rows,
  colorByInstrumentId,
}: {
  readonly active?: boolean | undefined;
  readonly label?: string | number | undefined;
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
}) {
  if (!active || label === undefined || rows.length === 0) {
    return null;
  }

  const ym = String(label);
  const items = rows.map((row) => {
    const point = row.monthlySeries.find((p) => p.yearMonth === ym);
    const drawdownBps = point?.drawdownBps ?? null;
    return {
      label: row.instrument.name,
      value: formatBpsToPercent(drawdownBps, { decimals: 1 }),
      color:
        colorByInstrumentId.get(row.instrument.id) ?? "var(--color-series-1)",
      valueClassName:
        drawdownBps !== null && drawdownBps < 0
          ? "text-negative"
          : "text-ink-primary",
    };
  });

  return (
    <ChartTooltip
      title={`${formatYearMonthLong(ym)} · Drawdown`}
      items={items}
    />
  );
}

export interface UnderwaterDrawdownChartProps {
  readonly title?: string | undefined;
  readonly subtitle?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly dashedBenchmark?: boolean | undefined;
  readonly monthsTimeline: readonly string[];
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly benchmarkInstrumentId: string | null;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly isLoading: boolean;
}

export function UnderwaterDrawdownChart({
  title,
  subtitle,
  headerAction,
  dashedBenchmark = false,
  monthsTimeline,
  selectedRows,
  benchmarkInstrumentId,
  colorByInstrumentId,
  isLoading,
}: UnderwaterDrawdownChartProps) {
  const chartData = useMemo<DrawdownDatum[]>(() => {
    const seriesLookup = new Map<string, Map<string, number>>();
    for (const row of selectedRows) {
      seriesLookup.set(
        row.instrument.id,
        new Map(row.monthlySeries.map((pt) => [pt.yearMonth, pt.drawdownBps])),
      );
    }
    return monthsTimeline.map((ym) => {
      const entries = new Map<string, string | number | null>();
      for (const row of selectedRows) {
        entries.set(
          row.instrument.id,
          seriesLookup.get(row.instrument.id)?.get(ym) ?? null,
        );
      }
      return { ...Object.fromEntries(entries), yearMonth: ym };
    });
  }, [monthsTimeline, selectedRows]);

  const isEmpty =
    !isLoading && (monthsTimeline.length === 0 || selectedRows.length === 0);

  return (
    <ChartCard
      title={title ?? "Drawdown comparativo (Underwater)"}
      subtitle={
        subtitle ??
        "Caída porcentual desde el máximo histórico anterior dentro del periodo seleccionado"
      }
      {...(headerAction !== undefined ? { headerAction } : {})}
      heightClass="h-64"
      isLoading={isLoading}
      isEmpty={isEmpty}
      emptyState={
        <EmptyState
          icon={<TrendingDown className="h-5 w-5" />}
          title="Sin datos de drawdown en el periodo"
          description="Selecciona al menos un instrumento con 12 o más meses de histórico para comparar caídas desde máximos."
          className="border-0 py-8 shadow-none"
        />
      }
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 640, height: 256 }}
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
          <ReferenceLine y={0} stroke="var(--color-border-strong)" />
          <XAxis
            dataKey="yearMonth"
            axisLine={false}
            tickLine={false}
            minTickGap={32}
            tickFormatter={(value: string, index: number) =>
              formatQuantitativeTickMonth(value, index === 0)
            }
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            dy={8}
          />
          <YAxis
            domain={["auto", 0]}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) =>
              formatBpsToPercent(value, { decimals: 0 })
            }
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            width={48}
          />
          <Tooltip
            cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            content={(props) => (
              <UnderwaterTooltipContent
                active={props.active}
                label={props.label}
                rows={selectedRows}
                colorByInstrumentId={colorByInstrumentId}
              />
            )}
          />
          {selectedRows.map((row) => {
            const color =
              colorByInstrumentId.get(row.instrument.id) ??
              "var(--color-series-1)";
            const isBm = row.instrument.id === benchmarkInstrumentId;
            return (
              <Line
                key={row.instrument.id}
                type="monotone"
                dataKey={row.instrument.id}
                name={row.instrument.name}
                stroke={color}
                strokeWidth={isBm ? 2 : 1.75}
                {...(isBm && dashedBenchmark ? { strokeDasharray: "4 4" } : {})}
                connectNulls={false}
                dot={false}
                activeDot={{
                  r: isBm ? 5 : 4,
                  fill: color,
                  stroke: "var(--color-surface)",
                  strokeWidth: 2,
                }}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
