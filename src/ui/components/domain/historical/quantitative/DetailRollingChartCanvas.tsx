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
import type { RollingReturnPointDto } from "@/shared/contracts/quantitative-analytics.contract";
import { formatBpsToPercent, formatYearMonthLong } from "@/shared/formatters";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { formatQuantitativeTickMonth } from "@/ui/components/domain/historical/quantitative/quantitative-formatters";

export interface DetailRollingChartCanvasProps {
  readonly points: readonly RollingReturnPointDto[];
  readonly windowMonths: 36 | 60;
}

export function DetailRollingChartCanvas({
  points,
  windowMonths,
}: DetailRollingChartCanvasProps) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 420, height: 176 }}
      >
        <LineChart
          data={[...points]}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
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
            minTickGap={36}
            tickFormatter={(value: string, idx: number) =>
              formatQuantitativeTickMonth(value, idx === 0)
            }
            tick={{ fill: "var(--color-ink-muted)", fontSize: 11 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) =>
              formatBpsToPercent(value, { decimals: 0, showSign: true })
            }
            tick={{ fill: "var(--color-ink-muted)", fontSize: 11 }}
            width={48}
          />
          <Tooltip
            content={({ active, label, payload }) => {
              if (!active || label === undefined) return null;
              const bps =
                typeof payload?.[0]?.value === "number"
                  ? payload[0].value
                  : null;
              return (
                <ChartTooltip
                  title={`${formatYearMonthLong(String(label))} · CAGR ${windowMonths === 36 ? "3A" : "5A"}`}
                  items={[
                    {
                      label: "CAGR móvil",
                      value: formatBpsToPercent(bps, {
                        decimals: 2,
                        showSign: true,
                      }),
                      color: "var(--color-action)",
                    },
                  ]}
                />
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="cagrBps"
            stroke="var(--color-action)"
            strokeWidth={2}
            dot={false}
            activeDot={{
              r: 4,
              fill: "var(--color-action)",
              stroke: "var(--color-surface)",
              strokeWidth: 2,
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
