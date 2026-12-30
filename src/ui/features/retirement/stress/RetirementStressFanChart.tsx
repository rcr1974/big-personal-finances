import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RetirementStressFanPointDto } from "@/shared/contracts/retirement.contract";
import { formatCentsCompactEur, formatCentsToEur } from "@/shared/formatters";
import { ChartTooltip } from "@/ui/components/ChartTooltip";

export interface RetirementStressFanChartProps {
  readonly fanSeries: readonly RetirementStressFanPointDto[];
  readonly targetRetirementAge: number;
  readonly publicPensionStartAge: number;
  readonly p10DepletionAge: number | null;
}

interface StressFanChartPoint extends RetirementStressFanPointDto {
  readonly band10To90: [number, number];
  readonly band25To75: [number, number];
}

interface TooltipPayloadEntry {
  readonly payload?: StressFanChartPoint;
}

function FanChartTooltipContent({
  active,
  payload,
}: {
  readonly active?: boolean;
  readonly payload?: readonly TooltipPayloadEntry[];
}) {
  const point = payload?.[0]?.payload;
  if (!active || point === undefined) {
    return null;
  }

  return (
    <ChartTooltip
      title={`Edad ${point.age} años`}
      subtitle="Percentiles en euros de hoy"
      items={[
        {
          label: "Percentil 90 (P90)",
          value: formatCentsToEur(point.p90Cents),
          color: "var(--color-action-soft)",
        },
        {
          label: "Percentil 75 (P75)",
          value: formatCentsToEur(point.p75Cents),
          color: "var(--color-action)",
        },
        {
          label: "Mediana (P50)",
          value: formatCentsToEur(point.p50Cents),
          color: "var(--color-brand)",
        },
        {
          label: "Percentil 25 (P25)",
          value: formatCentsToEur(point.p25Cents),
          color: "var(--color-action)",
        },
        {
          label: "Percentil 10 (P10)",
          value: formatCentsToEur(point.p10Cents),
          color: "var(--color-negative)",
        },
      ]}
    />
  );
}

export function RetirementStressFanChart({
  fanSeries,
  targetRetirementAge,
  publicPensionStartAge,
  p10DepletionAge,
}: RetirementStressFanChartProps) {
  const chartData: StressFanChartPoint[] = fanSeries.map((point) => ({
    ...point,
    band10To90: [point.p10Cents, point.p90Cents],
    band25To75: [point.p25Cents, point.p75Cents],
  }));

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink-primary">
          <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-brand" />
          Mediana (P50)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full bg-action/35"
          />
          Banda P25–P75
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full bg-action-soft"
          />
          Banda P10–P90
        </span>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 20, right: 12, left: 4, bottom: 16 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="var(--color-border)"
            />
            <XAxis
              dataKey="age"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12, fill: "var(--color-ink-muted)" }}
            />
            <YAxis
              tickFormatter={(value: number) => formatCentsCompactEur(value)}
              axisLine={false}
              tickLine={false}
              width={60}
              tick={{ fontSize: 12, fill: "var(--color-ink-muted)" }}
            />
            <Tooltip content={<FanChartTooltipContent />} />
            <ReferenceLine
              x={targetRetirementAge}
              stroke="var(--color-border-strong)"
              strokeDasharray="3 3"
              label={{
                value: `Retiro (${targetRetirementAge})`,
                position: "top",
                fill: "var(--color-ink-secondary)",
                fontSize: 11,
              }}
            />
            <ReferenceLine
              x={publicPensionStartAge}
              stroke="var(--color-border-strong)"
              strokeDasharray="3 3"
              label={{
                value: `Pensión (${publicPensionStartAge})`,
                position: "top",
                fill: "var(--color-ink-secondary)",
                fontSize: 11,
              }}
            />
            <Area
              type="monotone"
              dataKey="band10To90"
              stroke="none"
              fill="var(--color-action)"
              fillOpacity={0.14}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="band25To75"
              stroke="none"
              fill="var(--color-action)"
              fillOpacity={0.28}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="p50Cents"
              stroke="var(--color-brand)"
              strokeWidth={2.2}
              dot={false}
              isAnimationActive={false}
            />
            {p10DepletionAge !== null && (
              <ReferenceDot
                x={p10DepletionAge}
                y={0}
                r={4}
                fill="var(--color-negative)"
                stroke="var(--color-surface)"
                strokeWidth={1.5}
                label={{
                  value: `P10 agotado (${p10DepletionAge}a)`,
                  position: "bottom",
                  fill: "var(--color-negative)",
                  fontSize: 11,
                }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
