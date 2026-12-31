import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  InstrumentQuantitativeRowDto,
  RegimeBandDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { formatYearMonthLong } from "@/shared/formatters";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { formatBase100Value } from "@/ui/components/domain/historical/historical-utils";
import {
  formatQuantitativeTickMonth,
  MARKET_REGIME_LABELS,
} from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

interface Base100Datum {
  yearMonth: string;
  [instrumentId: string]: string | number | null;
}

function resolveRegimeAtMonth(
  yearMonth: string,
  bands: readonly RegimeBandDto[],
): string | undefined {
  const match = bands.find(
    (band) => yearMonth >= band.fromMonth && yearMonth <= band.toMonth,
  );
  return match !== undefined
    ? `Régimen: ${MARKET_REGIME_LABELS[match.regime]}`
    : undefined;
}

function Base100TooltipContent({
  active,
  label,
  rows,
  regimeBands,
  showRegimeBands,
  colorByInstrumentId,
}: {
  readonly active?: boolean | undefined;
  readonly label?: string | number | undefined;
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly regimeBands: readonly RegimeBandDto[];
  readonly showRegimeBands: boolean;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
}) {
  if (!active || label === undefined || rows.length === 0) {
    return null;
  }

  const ym = String(label);
  const items = rows.map((row) => {
    const point = row.monthlySeries.find((p) => p.yearMonth === ym);
    return {
      label: row.instrument.name,
      value: formatBase100Value(point?.base100 ?? null),
      color:
        colorByInstrumentId.get(row.instrument.id) ?? "var(--color-series-1)",
    };
  });

  const regimeSubtitle = showRegimeBands
    ? resolveRegimeAtMonth(ym, regimeBands)
    : undefined;

  return (
    <ChartTooltip
      title={formatYearMonthLong(ym)}
      {...(regimeSubtitle !== undefined ? { subtitle: regimeSubtitle } : {})}
      items={items}
    />
  );
}

export interface MonthlyBase100ChartCanvasProps {
  readonly monthsTimeline: readonly string[];
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly regimeBands: readonly RegimeBandDto[];
  readonly showRegimeBands: boolean;
  readonly benchmarkInstrumentId: string | null;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
  readonly dashedBenchmark?: boolean | undefined;
}

export function MonthlyBase100ChartCanvas({
  monthsTimeline,
  selectedRows,
  regimeBands,
  showRegimeBands,
  benchmarkInstrumentId,
  colorByInstrumentId,
  dashedBenchmark = false,
}: MonthlyBase100ChartCanvasProps) {
  const chartData = useMemo<Base100Datum[]>(() => {
    const seriesLookup = new Map<string, Map<string, number>>();
    for (const row of selectedRows) {
      seriesLookup.set(
        row.instrument.id,
        new Map(row.monthlySeries.map((pt) => [pt.yearMonth, pt.base100])),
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

  const activeBands = useMemo(
    () =>
      showRegimeBands
        ? regimeBands.filter(
            (band) => band.regime === "crisis" || band.regime === "recovery",
          )
        : [],
    [showRegimeBands, regimeBands],
  );

  return (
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
          {activeBands.map((band) => (
            <ReferenceArea
              key={`${band.regime}-${band.fromMonth}-${band.toMonth}`}
              x1={band.fromMonth}
              x2={band.toMonth}
              fill={
                band.regime === "crisis"
                  ? "var(--color-negative-soft)"
                  : "var(--color-warning-soft)"
              }
              fillOpacity={0.85}
              stroke="none"
            />
          ))}
          <ReferenceLine
            y={100}
            stroke="var(--color-border-strong)"
            strokeDasharray="3 3"
          />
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
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) => String(Math.round(value))}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            width={48}
          />
          <Tooltip
            cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            content={(props) => (
              <Base100TooltipContent
                active={props.active}
                label={props.label}
                rows={selectedRows}
                regimeBands={regimeBands}
                showRegimeBands={showRegimeBands}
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
                strokeWidth={isBm ? 2.25 : 2}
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
    </div>
  );
}
