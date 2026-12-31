import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BucketRowDto } from "@/shared/contracts/buckets.contract";
import {
  formatBpsToPercent,
  formatBpsToPercentagePoints,
  formatCentsCompactEur,
  formatCentsToEur,
} from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { BUCKET_CHART_LABELS } from "@/ui/features/buckets/bucket-styles";
import { cn } from "@/ui/lib/utils";

type ComparisonMode = "percent" | "eur";

interface BucketChartDatum {
  readonly name: string;
  readonly actualMetric: number;
  readonly targetMetric: number;
  readonly bucket: BucketRowDto;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly {
    readonly payload?: BucketChartDatum;
  }[];
}

function BucketsComparisonTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || payload === undefined || payload.length === 0) {
    return null;
  }
  const datum = payload[0]?.payload;
  if (datum === undefined) {
    return null;
  }

  const { bucket } = datum;
  const deviationPp = formatBpsToPercentagePoints(bucket.deviationBps, {
    showSign: true,
    decimals: 2,
  });
  const bandLabel = `±${formatBpsToPercent(bucket.toleranceBps, { decimals: 2 })}`;

  return (
    <ChartTooltip
      title={bucket.label}
      items={[
        {
          label: "Real",
          value: `${formatBpsToPercent(bucket.actualBps, { decimals: 2 })} (${formatCentsToEur(bucket.actualValueCents)})`,
          color: "var(--color-action)",
        },
        {
          label: "Objetivo",
          value: `${formatBpsToPercent(bucket.targetBps, { decimals: 2 })} (${formatCentsToEur(bucket.targetValueCents)})`,
          color: "var(--color-border-strong)",
        },
      ]}
      footer={{
        label: "Desviación",
        value: `${deviationPp} · Banda ${bandLabel}`,
      }}
    />
  );
}

export interface BucketsComparisonChartProps {
  buckets: readonly BucketRowDto[];
  isLoading?: boolean;
}

export function BucketsComparisonChart({
  buckets,
  isLoading = false,
}: BucketsComparisonChartProps) {
  const [mode, setMode] = useState<ComparisonMode>("percent");

  const data: BucketChartDatum[] = buckets.map((bucket) => ({
    name: BUCKET_CHART_LABELS[bucket.bucketKey],
    actualMetric: mode === "percent" ? bucket.actualBps : bucket.actualValueCents,
    targetMetric: mode === "percent" ? bucket.targetBps : bucket.targetValueCents,
    bucket,
  }));

  const realLabel = mode === "percent" ? "Real (%)" : "Real (€)";
  const targetLabel = mode === "percent" ? "Objetivo (%)" : "Objetivo (€)";

  return (
    <ChartCard
      title="Distribución real frente a objetivo"
      subtitle="Comparativa de peso actual frente a la asignación objetivo por cubo"
      isLoading={isLoading}
      heightClass="h-72"
      headerAction={
        <div
          role="group"
          aria-label="Modo de visualización de gráfica"
          className="inline-flex items-center rounded-control border border-border bg-canvas p-0.5"
        >
          <button
            type="button"
            aria-pressed={mode === "percent"}
            onClick={() => setMode("percent")}
            className={cn(
              "cursor-pointer rounded-sm px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
              mode === "percent"
                ? "bg-brand-soft text-brand"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            Porcentaje (%)
          </button>
          <button
            type="button"
            aria-pressed={mode === "eur"}
            onClick={() => setMode("eur")}
            className={cn(
              "cursor-pointer rounded-sm px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action/40",
              mode === "eur"
                ? "bg-brand-soft text-brand"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            Importe (€)
          </button>
        </div>
      }
      legend={
        <>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-action"
            />
            <span>{realLabel}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-border-strong"
            />
            <span>{targetLabel}</span>
          </span>
        </>
      }
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
          barGap={8}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--color-border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--color-ink-muted)", fontSize: 12 }}
            width={56}
            tickFormatter={(val: number) =>
              mode === "percent"
                ? formatBpsToPercent(val, { decimals: 0 })
                : formatCentsCompactEur(val)
            }
          />
          <Tooltip
            cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.5 }}
            content={<BucketsComparisonTooltip />}
          />
          <Bar
            dataKey="actualMetric"
            name={realLabel}
            fill="var(--color-action)"
            radius={[4, 4, 0, 0]}
            maxBarSize={44}
          />
          <Bar
            dataKey="targetMetric"
            name={targetLabel}
            fill="var(--color-border-strong)"
            radius={[4, 4, 0, 0]}
            maxBarSize={44}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
