import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StressTestBucketImpactDto } from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import {
  type BucketImpactChartDatum,
  buildBucketChartData,
} from "@/ui/features/stress-test/stress-test-charts.helpers";

function BucketImpactTooltipContent({
  active,
  datum,
}: {
  readonly active?: boolean | undefined;
  readonly datum?: BucketImpactChartDatum | undefined;
}) {
  if (!active || datum === undefined) {
    return null;
  }
  const { bucket } = datum;
  return (
    <ChartTooltip
      title={datum.label}
      subtitle={`Peso actual: ${formatBpsToPercent(bucket.portfolioWeightBps, { decimals: 1 })}`}
      items={[
        { label: "Valor actual", value: formatCentsToEur(bucket.currentValueCents) },
        {
          label: "Caída estimada",
          value: formatBpsToPercent(bucket.estimatedShockBps, {
            decimals: 1,
            showSign: bucket.estimatedShockBps > 0,
          }),
          color: datum.isNegative ? "var(--color-negative)" : "var(--color-positive)",
          valueClassName: datum.isNegative ? "text-negative" : "text-positive-text",
        },
        {
          label: "Impacto estimado",
          value: formatCentsToEur(bucket.estimatedImpactCents, {
            showSign: bucket.estimatedImpactCents > 0,
          }),
        },
      ]}
      footer={{
        label: "Valor en escenario",
        value: formatCentsToEur(bucket.postStressValueCents),
      }}
    />
  );
}

export interface BucketImpactChartCardProps {
  readonly buckets: readonly StressTestBucketImpactDto[];
  readonly shockBps: number;
  readonly isLoading?: boolean;
}

export function BucketImpactChartCard({
  buckets,
  shockBps,
  isLoading = false,
}: BucketImpactChartCardProps) {
  const data = buildBucketChartData(buckets);
  const referenceAbsBps = Math.abs(shockBps);
  const domainMax = Math.max(
    data.reduce((max, item) => Math.max(max, item.absShockBps), referenceAbsBps) + 300,
    1000,
  );
  const chartHeight = Math.max(200, data.length * 48);
  const msciLabel = formatBpsToPercent(shockBps, { decimals: 1 });

  return (
    <ChartCard
      title="Impacto por cubo patrimonial"
      subtitle={`Caída estimada frente a MSCI World EUR (${msciLabel})`}
      isLoading={isLoading}
      isEmpty={data.length === 0}
      heightClass="h-auto"
      emptyState={
        <p className="py-8 text-center text-[13px] text-ink-secondary">
          No hay cubos con saldo positivo en este escenario.
        </p>
      }
      legend={
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block w-4 border-t-2 border-dashed border-ink-secondary"
          />
          <span className="tabular-nums">MSCI World EUR ({msciLabel})</span>
        </span>
      }
    >
      <div style={{ height: `${chartHeight}px` }} className="w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 480, height: chartHeight }}
        >
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 8, right: 128, bottom: 8, left: 4 }}
            barCategoryGap="30%"
          >
            <XAxis type="number" hide domain={[0, domainMax]} />
            <YAxis
              type="category"
              dataKey="label"
              width={148}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--color-ink-primary)", fontSize: 12 }}
            />
            <ReferenceLine
              x={referenceAbsBps}
              stroke="var(--color-ink-secondary)"
              strokeDasharray="4 4"
            />
            <Tooltip
              cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
              content={(props) => (
                <BucketImpactTooltipContent
                  active={props.active}
                  datum={props.payload?.[0]?.payload as BucketImpactChartDatum | undefined}
                />
              )}
            />
            <Bar dataKey="absShockBps" name="Caída estimada" radius={[0, 4, 4, 0]} barSize={10} minPointSize={4}>
              {data.map((entry) => (
                <Cell
                  key={entry.key}
                  fill={entry.isNegative ? "var(--color-negative)" : "var(--color-positive)"}
                />
              ))}
              <LabelList
                dataKey="valueLabel"
                position="right"
                offset={10}
                style={{ fill: "var(--color-ink-primary)", fontSize: 11, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
