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
  type PortfolioHistoryPointDto,
  PortfolioHistoryPointSchema,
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

export interface PortfolioValueDotProps {
  cx?: number | undefined;
  cy?: number | undefined;
  payload?: { readonly isEstimated?: boolean | undefined } | undefined;
}

export function PortfolioValueDot({
  cx,
  cy,
  payload,
}: PortfolioValueDotProps) {
  if (typeof cx !== "number" || typeof cy !== "number") {
    return null;
  }

  const isEstimated = payload?.isEstimated === true;
  if (isEstimated) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={4}
        fill="var(--color-surface)"
        stroke="var(--color-brand)"
        strokeWidth={2}
        data-estimated="true"
      />
    );
  }

  return (
    <circle
      cx={cx}
      cy={cy}
      r={3}
      fill="var(--color-brand)"
      strokeWidth={0}
      data-estimated="false"
    />
  );
}

export interface PortfolioEvolutionTooltipContentProps {
  active?: boolean;
  payload?: ReadonlyArray<{ readonly payload?: unknown }>;
}

export function PortfolioEvolutionTooltipContent({
  active,
  payload,
}: PortfolioEvolutionTooltipContentProps) {
  if (!active || payload === undefined || payload.length === 0) {
    return null;
  }

  const parsed = PortfolioHistoryPointSchema.safeParse(payload[0]?.payload);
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
          label: "Valor de cartera",
          value: formatCentsToEur(point.totalValueCents),
          color: "var(--color-brand)",
        },
        {
          label: "Aportado neto",
          value: formatCentsToEur(point.netContributedCents),
          color: "var(--color-ink-muted)",
        },
        {
          label: "Ganancia / Pérdida",
          value: formatCentsToEur(point.gainLossCents, { showSign: true }),
          valueClassName: gainToneClass,
        },
      ]}
      footer={{
        label: "Rentabilidad",
        value: returnLabel,
      }}
    />
  );
}

export interface PortfolioEvolutionChartProps {
  points: readonly PortfolioHistoryPointDto[];
  range: ChartRange;
  onRangeChange: (nextRange: ChartRange) => void;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function PortfolioEvolutionChart({
  points,
  range,
  onRangeChange,
  isLoading,
  error = null,
  onRetry,
}: PortfolioEvolutionChartProps) {
  const chartData = [...points];

  return (
    <ChartCard
      title="Evolución de cartera"
      subtitle="Valor de mercado frente al capital aportado neto (traspasos neutros)"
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
          title="Sin historial de cartera todavía"
          description="Añade vehículos y registra valoraciones mensuales para ver la evolución de tu cartera."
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
            Valor de cartera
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
              id="portfolioValueGradient"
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
              <PortfolioEvolutionTooltipContent
                active={tooltipProps.active}
                payload={tooltipProps.payload}
              />
            )}
          />
          <Area
            type="monotone"
            dataKey="totalValueCents"
            name="Valor de cartera"
            stroke="var(--color-brand)"
            strokeWidth={2}
            fill="url(#portfolioValueGradient)"
            dot={(dotProps) => (
              <PortfolioValueDot
                key={`portfolio-dot-${dotProps.index}`}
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
