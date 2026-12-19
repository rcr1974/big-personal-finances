import { TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  type NetWorthHistoryPointDto,
  NetWorthHistoryPointSchema,
} from "@/shared/contracts/dashboard.contract";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import {
  formatCentsCompactEur,
  formatCentsToEur,
  formatYearMonthLong,
  formatYearMonthShort,
} from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartRangeSelector } from "@/ui/components/ChartRangeSelector";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";

export interface NetWorthTooltipContentProps {
  active?: boolean;
  payload?: ReadonlyArray<{ readonly payload?: unknown }>;
}

export function NetWorthTooltipContent({
  active,
  payload,
}: NetWorthTooltipContentProps) {
  if (!active || payload === undefined || payload.length === 0) {
    return null;
  }

  const parsed = NetWorthHistoryPointSchema.safeParse(payload[0]?.payload);
  if (!parsed.success) {
    return null;
  }

  const point = parsed.data;

  return (
    <ChartTooltip
      title={formatYearMonthLong(point.yearMonth)}
      {...(point.isEstimated ? { subtitle: "(mes abierto / estimado)" } : {})}
      items={[
        {
          label: "Liquidez",
          value: formatCentsToEur(point.liquidityCents),
          color: "var(--color-positive)",
        },
        {
          label: "Cartera",
          value: formatCentsToEur(point.portfolioCents),
          color: "var(--color-brand)",
        },
      ]}
      footer={{
        label: "Patrimonio neto",
        value: formatCentsToEur(point.netWorthCents),
      }}
    />
  );
}

export interface NetWorthChartProps {
  points: readonly NetWorthHistoryPointDto[];
  range: ChartRange;
  onRangeChange: (nextRange: ChartRange) => void;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function NetWorthChart({
  points,
  range,
  onRangeChange,
  isLoading,
  error = null,
  onRetry,
}: NetWorthChartProps) {
  const chartData = [...points];
  const hasEstimatedPoints = chartData.some((point) => point.isEstimated);

  return (
    <ChartCard
      title="Evolución del patrimonio"
      subtitle="Liquidez acumulada y cartera de inversiones"
      headerAction={
        <ChartRangeSelector
          value={range}
          onChange={onRangeChange}
          disabled={isLoading}
        />
      }
      isLoading={isLoading}
      error={error}
      {...(onRetry !== undefined ? { onRetry } : {})}
      isEmpty={!isLoading && error === null && chartData.length === 0}
      emptyState={
        <EmptyState
          icon={<TrendingUp className="h-5 w-5" />}
          title="Sin evolución patrimonial todavía"
          description="Cuando registres tus cuentas y valoraciones mensuales verás aquí la evolución de tu patrimonio neto."
          className="border-0 py-8 shadow-none"
        />
      }
      legend={
        <>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: "var(--color-positive)" }}
            />
            Liquidez
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: "var(--color-brand)" }}
            />
            Cartera
          </span>
          {hasEstimatedPoints && (
            <span className="text-ink-muted">
              Incluye mes abierto / estimado
            </span>
          )}
        </>
      }
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 640, height: 288 }}
      >
        <AreaChart
          data={chartData}
          stackOffset="sign"
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient
              id="dashboardLiquidityGradient"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="5%"
                stopColor="var(--color-positive)"
                stopOpacity={0.22}
              />
              <stop
                offset="95%"
                stopColor="var(--color-positive)"
                stopOpacity={0.03}
              />
            </linearGradient>
            <linearGradient
              id="dashboardPortfolioGradient"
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
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="yearMonth"
            tickFormatter={(value: string) => formatYearMonthShort(value)}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            dy={8}
          />
          <YAxis
            tickFormatter={(value: number) => formatCentsCompactEur(value)}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            width={56}
          />
          <Tooltip
            cursor={{ stroke: "var(--color-border-strong)", strokeWidth: 1 }}
            content={(tooltipProps) => (
              <NetWorthTooltipContent
                active={tooltipProps.active}
                payload={tooltipProps.payload}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="liquidityCents"
            stackId="netWorth"
            name="Liquidez"
            stroke="var(--color-positive)"
            strokeWidth={2}
            fill="url(#dashboardLiquidityGradient)"
            activeDot={{
              r: 4,
              fill: "var(--color-positive)",
              stroke: "var(--color-surface)",
              strokeWidth: 2,
            }}
          />
          <Area
            type="monotone"
            dataKey="portfolioCents"
            stackId="netWorth"
            name="Cartera"
            stroke="var(--color-brand)"
            strokeWidth={2}
            fill="url(#dashboardPortfolioGradient)"
            activeDot={{
              r: 5,
              fill: "var(--color-brand)",
              stroke: "var(--color-surface)",
              strokeWidth: 2,
            }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
