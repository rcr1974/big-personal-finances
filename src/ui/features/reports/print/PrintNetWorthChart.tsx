import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { NetWorthHistoryPointDto } from "@/shared/contracts/dashboard.contract";
import { formatCentsCompactEur } from "@/shared/formatters";
import {
  formatChartMonthTick,
  formatPeriodRangeShort,
  isSameCalendarYear,
} from "@/ui/features/reports/print/print-formatters.helpers";

export interface PrintNetWorthChartProps {
  readonly series: readonly NetWorthHistoryPointDto[];
  readonly fromMonth: string;
  readonly toMonth: string;
}

export function PrintNetWorthChart({
  series,
  fromMonth,
  toMonth,
}: PrintNetWorthChartProps) {
  const sameYear = isSameCalendarYear(series);
  const chartData = series.map((point) => ({
    label: formatChartMonthTick(point.yearMonth, sameYear),
    liquidityCents: point.liquidityCents,
    portfolioCents: point.portfolioCents,
  }));

  const rangeLabel = formatPeriodRangeShort(fromMonth, toMonth);

  return (
    <section className="rounded-control border border-border bg-surface p-4 break-inside-avoid">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="font-display text-sm font-semibold text-ink-primary">
          Evolución del patrimonio ({rangeLabel})
        </h2>
        <div className="flex items-center gap-4 text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-brand"
            />
            Cartera
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-positive"
            />
            Liquidez
          </span>
        </div>
      </div>

      {chartData.length === 0 ? (
        <p className="py-8 text-center text-xs text-ink-muted">
          Sin serie histórica disponible en este periodo.
        </p>
      ) : (
        <div className="flex justify-center overflow-x-auto">
          <AreaChart
            width={680}
            height={210}
            data={chartData}
            margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient
                id="printPortfolioFill"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor="var(--color-action)"
                  stopOpacity={0.22}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-action)"
                  stopOpacity={0.03}
                />
              </linearGradient>
              <linearGradient
                id="printLiquidityFill"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="5%"
                  stopColor="var(--color-positive)"
                  stopOpacity={0.2}
                />
                <stop
                  offset="95%"
                  stopColor="var(--color-positive)"
                  stopOpacity={0.04}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--color-border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
            />
            <YAxis
              width={56}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
              tickFormatter={(value: number) => formatCentsCompactEur(value)}
            />
            <Area
              type="monotone"
              dataKey="liquidityCents"
              stackId="netWorth"
              stroke="var(--color-positive)"
              strokeWidth={1.75}
              fill="url(#printLiquidityFill)"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="portfolioCents"
              stackId="netWorth"
              stroke="var(--color-brand)"
              strokeWidth={1.75}
              fill="url(#printPortfolioFill)"
              isAnimationActive={false}
            />
          </AreaChart>
        </div>
      )}
    </section>
  );
}
