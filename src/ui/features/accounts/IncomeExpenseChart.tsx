import { BarChart3 } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  type ChartRange,
  type MonthlyFlowHistoryPointDto,
  MonthlyFlowHistoryPointSchema,
} from "@/shared/contracts/monthly-flows.contract";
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

export interface IncomeExpenseTooltipContentProps {
  active?: boolean;
  payload?: ReadonlyArray<{ readonly payload?: unknown }>;
}

export function IncomeExpenseTooltipContent({
  active,
  payload,
}: IncomeExpenseTooltipContentProps) {
  if (!active || payload === undefined || payload.length === 0) {
    return null;
  }

  const parsed = MonthlyFlowHistoryPointSchema.safeParse(payload[0]?.payload);
  if (!parsed.success) {
    return null;
  }

  const point = parsed.data;
  const savingsRateLabel =
    point.savingsRateRatio !== null
      ? formatRatioToPercent(point.savingsRateRatio)
      : "—";

  return (
    <ChartTooltip
      title={formatYearMonthLong(point.yearMonth)}
      subtitle={point.isClosed ? "Mes cerrado" : "Mes abierto"}
      items={[
        {
          label: "Ingresos",
          value: formatCentsToEur(point.incomeCents),
          color: "var(--color-positive)",
          valueClassName: "text-positive-text",
        },
        {
          label: "Gastos",
          value: formatCentsToEur(point.expenseCents),
          color: "var(--color-negative)",
          valueClassName: "text-negative",
        },
        {
          label: "Ahorro neto",
          value: formatCentsToEur(point.netSavingsCents, { showSign: true }),
          color: "var(--color-brand)",
          valueClassName:
            point.netSavingsCents < 0 ? "text-negative" : "text-brand",
        },
      ]}
      footer={{
        label: "Tasa de ahorro",
        value: savingsRateLabel,
      }}
    />
  );
}

export interface IncomeExpenseChartProps {
  points: readonly MonthlyFlowHistoryPointDto[];
  range: ChartRange;
  onRangeChange: (nextRange: ChartRange) => void;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function IncomeExpenseChart({
  points,
  range,
  onRangeChange,
  isLoading,
  error = null,
  onRetry,
}: IncomeExpenseChartProps) {
  const chartData = [...points];

  return (
    <ChartCard
      title="Evolución de ingresos, gastos y ahorro"
      subtitle="Ahorro operativo mensual (excluye traspasos internos y ajustes de cuadre)"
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
          icon={<BarChart3 className="h-5 w-5" />}
          title="Sin historial de flujos todavía"
          description="Registra tu primer flujo mensual para ver la evolución"
          className="border-0 py-8 shadow-none"
        />
      }
      legend={
        <>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[3px]"
              style={{ backgroundColor: "var(--color-positive)" }}
            />
            Ingresos
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-[3px]"
              style={{ backgroundColor: "var(--color-negative)" }}
            />
            Gastos
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full"
              style={{ backgroundColor: "var(--color-brand)" }}
            />
            Ahorro neto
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
            cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
            content={(tooltipProps) => (
              <IncomeExpenseTooltipContent
                active={tooltipProps.active}
                payload={tooltipProps.payload}
              />
            )}
          />
          <Bar
            dataKey="incomeCents"
            name="Ingresos"
            fill="var(--color-positive)"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="expenseCents"
            name="Gastos"
            fill="var(--color-negative)"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
          <Line
            type="monotone"
            dataKey="netSavingsCents"
            name="Ahorro neto"
            stroke="var(--color-brand)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--color-brand)", strokeWidth: 0 }}
            activeDot={{ r: 5, fill: "var(--color-brand)" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
