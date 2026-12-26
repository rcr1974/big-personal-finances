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
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { formatQuantitativeTickMonth } from "@/ui/components/domain/historical/quantitative/quantitative-formatters";
import type {
  RollingChartDatum,
  RollingWindowOption,
} from "@/ui/components/domain/historical/quantitative/rolling-returns.helpers";

function RollingTooltipContent({
  active,
  label,
  windowMonths,
  rows,
  colorByInstrumentId,
}: {
  readonly active?: boolean | undefined;
  readonly label?: string | number | undefined;
  readonly windowMonths: RollingWindowOption;
  readonly rows: readonly InstrumentQuantitativeRowDto[];
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
}) {
  if (!active || label === undefined || rows.length === 0) return null;
  const ym = String(label);
  const items = rows.map((row) => {
    const summary = windowMonths === 36 ? row.rolling3y : row.rolling5y;
    const point = summary.points.find((pt) => pt.endMonth === ym);
    return {
      label: row.instrument.name,
      value: formatBpsToPercent(point?.cagrBps ?? null, {
        decimals: 2,
        showSign: true,
      }),
      color:
        colorByInstrumentId.get(row.instrument.id) ?? "var(--color-series-1)",
    };
  });

  return (
    <ChartTooltip
      title={`${formatYearMonthLong(ym)} · CAGR ${windowMonths === 36 ? "3A" : "5A"}`}
      items={items}
    />
  );
}

export interface RollingReturnsChartCanvasProps {
  readonly chartData: readonly RollingChartDatum[];
  readonly selectedRows: readonly InstrumentQuantitativeRowDto[];
  readonly windowMonths: RollingWindowOption;
  readonly benchmarkInstrumentId: string | null;
  readonly colorByInstrumentId: ReadonlyMap<string, string>;
}

export function RollingReturnsChartCanvas({
  chartData,
  selectedRows,
  windowMonths,
  benchmarkInstrumentId,
  colorByInstrumentId,
}: RollingReturnsChartCanvasProps) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 640, height: 256 }}
      >
        <LineChart
          data={[...chartData]}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeDasharray="3 3"
          />
          <ReferenceLine y={0} stroke="var(--color-border-strong)" />
          <XAxis
            dataKey="endMonth"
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
            tickFormatter={(value: number) =>
              formatBpsToPercent(value, { decimals: 0, showSign: true })
            }
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            width={52}
          />
          <Tooltip
            cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            content={(props) => (
              <RollingTooltipContent
                active={props.active}
                label={props.label}
                windowMonths={windowMonths}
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
                strokeWidth={isBm ? 2.25 : 1.75}
                connectNulls={false}
                dot={false}
                activeDot={{
                  r: 4,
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
