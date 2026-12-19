import { TrendingUp } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartRange } from "@/shared/contracts/monthly-flows.contract";
import {
  type VehicleHistoryPointDto,
  VehicleHistoryPointSchema,
} from "@/shared/contracts/portfolio.contract";
import {
  formatCentsCompactEur,
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
  formatYearMonthShort,
} from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartRangeSelector } from "@/ui/components/ChartRangeSelector";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { EmptyState } from "@/ui/components/EmptyState";
import { PortfolioValueDot } from "@/ui/features/portfolio/PortfolioEvolutionChart";

export interface VehicleHistoryTooltipContentProps {
  active?: boolean;
  payload?: ReadonlyArray<{ readonly payload?: unknown }>;
}

export function VehicleHistoryTooltipContent({
  active,
  payload,
}: VehicleHistoryTooltipContentProps) {
  if (!active || payload === undefined || payload.length === 0) {
    return null;
  }

  const parsed = VehicleHistoryPointSchema.safeParse(payload[0]?.payload);
  if (!parsed.success) {
    return null;
  }

  const point = parsed.data;
  const gainToneClass =
    point.gainLossCents > 0
      ? "text-positive-text"
      : point.gainLossCents < 0
        ? "text-negative"
        : "text-ink-primary";

  const monthlyChangeLabel =
    point.monthlyChangeCents !== null
      ? formatCentsToEur(point.monthlyChangeCents, { showSign: true })
      : "—";

  const monthlyChangeToneClass =
    point.monthlyChangeCents === null
      ? "text-ink-muted"
      : point.monthlyChangeCents > 0
        ? "text-positive-text"
        : point.monthlyChangeCents < 0
          ? "text-negative"
          : "text-ink-primary";

  const returnLabel =
    point.gainLossRatio !== null
      ? formatRatioToPercent(point.gainLossRatio, { showSign: true })
      : "—";

  return (
    <ChartTooltip
      title={formatYearMonthLong(point.yearMonth)}
      {...(point.isEstimated ? { subtitle: "(estimado por arrastre)" } : {})}
      items={[
        {
          label: "Valor del vehículo",
          value: formatCentsToEur(point.totalValueCents),
          color: "var(--color-brand)",
        },
        {
          label: "Aportado neto",
          value: formatCentsToEur(point.netContributedCents),
          color: "var(--color-ink-muted)",
        },
        {
          label: "Ganancia acumulada",
          value: formatCentsToEur(point.gainLossCents, { showSign: true }),
          valueClassName: gainToneClass,
        },
        {
          label: "Variación mensual",
          value: monthlyChangeLabel,
          valueClassName: monthlyChangeToneClass,
        },
      ]}
      footer={{
        label: "Rentabilidad",
        value: returnLabel,
      }}
    />
  );
}

export interface VehicleHistoryChartProps {
  points: readonly VehicleHistoryPointDto[];
  range: ChartRange;
  onRangeChange: (nextRange: ChartRange) => void;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function VehicleHistoryChart({
  points,
  range,
  onRangeChange,
  isLoading,
  error = null,
  onRetry,
}: VehicleHistoryChartProps) {
  const chartData = [...points];

  return (
    <ChartCard
      title="Histórico del vehículo"
      subtitle="Valor mensual frente al capital aportado neto"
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
          title="Sin historial registrado todavía"
          description="Registra valoraciones mensuales para visualizar la evolución de este vehículo."
          className="border-0 py-8 shadow-none"
        />
      }
      legend={
        <>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full"
              style={{ backgroundColor: "var(--color-brand)" }}
            />
            Valor del vehículo
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-0 w-4 border-t-2 border-dashed border-ink-muted"
            />
            Aportado neto
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full border-2 border-brand bg-surface"
            />
            Estimado por arrastre
          </span>
        </>
      }
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={0}
        initialDimension={{ width: 640, height: 288 }}
      >
        <ComposedChart
          data={chartData}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <defs>
            <linearGradient
              id="vehicleValueGradient"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="5%"
                stopColor="var(--color-action)"
                stopOpacity={0.18}
              />
              <stop
                offset="95%"
                stopColor="var(--color-action)"
                stopOpacity={0.01}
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
              <VehicleHistoryTooltipContent
                active={tooltipProps.active}
                payload={tooltipProps.payload}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="totalValueCents"
            name="Valor del vehículo"
            stroke="var(--color-brand)"
            strokeWidth={2}
            fill="url(#vehicleValueGradient)"
            dot={(dotProps) => (
              <PortfolioValueDot
                key={`vehicle-dot-${dotProps.index}`}
                cx={dotProps.cx}
                cy={dotProps.cy}
                payload={dotProps.payload}
              />
            )}
            activeDot={{
              r: 5,
              fill: "var(--color-brand)",
              stroke: "var(--color-surface)",
              strokeWidth: 2,
            }}
          />
          <Line
            type="monotone"
            dataKey="netContributedCents"
            name="Aportado neto"
            stroke="var(--color-ink-muted)"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={false}
            activeDot={{ r: 4, fill: "var(--color-ink-muted)" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
