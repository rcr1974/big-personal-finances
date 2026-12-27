import {
  Bar,
  BarChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { XRaySectorWeight } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import { XRAY_SECTOR_LABELS } from "@/ui/components/domain/historical/xray/xray-formatters";

export interface XRaySectorTooltipContentProps {
  readonly active?: boolean | undefined;
  readonly sectorLabel?: string | undefined;
  readonly weightBps?: number | undefined;
}

export function XRaySectorTooltipContent({
  active,
  sectorLabel,
  weightBps,
}: XRaySectorTooltipContentProps) {
  if (!active || sectorLabel === undefined || weightBps === undefined) {
    return null;
  }

  return (
    <ChartTooltip
      title={sectorLabel}
      items={[
        {
          label: "Peso sectorial",
          value: formatBpsToPercent(weightBps),
          color: "var(--color-action)",
        },
      ]}
    />
  );
}

export interface XRaySectorWeightsChartProps {
  readonly sectorWeights: readonly XRaySectorWeight[];
}

interface SectorChartDatum {
  readonly sector: string;
  readonly label: string;
  readonly weightBps: number;
  readonly weightText: string;
}

export function XRaySectorWeightsChart({
  sectorWeights,
}: XRaySectorWeightsChartProps) {
  const chartData: SectorChartDatum[] = sectorWeights.map((item) => ({
    sector: item.sector,
    label: XRAY_SECTOR_LABELS[item.sector],
    weightBps: item.weightBps,
    weightText: formatBpsToPercent(item.weightBps),
  }));

  const maxBps = chartData.reduce(
    (highest, item) => (item.weightBps > highest ? item.weightBps : highest),
    0,
  );
  const domainMax = Math.max(maxBps, 100);
  const chartHeight = Math.max(220, chartData.length * 36);
  const countLabel = `${sectorWeights.length} ${sectorWeights.length === 1 ? "sector" : "sectores"}`;

  return (
    <ChartCard
      title="Pesos por sector"
      headerAction={
        sectorWeights.length > 0 ? (
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {countLabel}
          </span>
        ) : undefined
      }
      heightClass="h-auto"
      isEmpty={sectorWeights.length === 0}
      emptyState={
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] text-ink-secondary">
          Sin desglose sectorial disponible en Yahoo Finance para este
          instrumento.
        </p>
      }
    >
      <div style={{ height: `${chartHeight}px` }} className="w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 520, height: chartHeight }}
        >
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 56, bottom: 4, left: 0 }}
            barCategoryGap="28%"
          >
            <XAxis type="number" hide domain={[0, domainMax]} />
            <YAxis
              type="category"
              dataKey="label"
              width={156}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--color-ink-primary)", fontSize: 13 }}
            />
            <Tooltip
              cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
              content={(tooltipProps) => {
                const payloadEntry = tooltipProps.payload?.[0]?.payload as
                  | SectorChartDatum
                  | undefined;
                return (
                  <XRaySectorTooltipContent
                    active={tooltipProps.active}
                    sectorLabel={payloadEntry?.label}
                    weightBps={payloadEntry?.weightBps}
                  />
                );
              }}
            />
            <Bar
              dataKey="weightBps"
              name="Peso sectorial"
              fill="var(--color-action)"
              radius={[0, 4, 4, 0]}
              barSize={10}
            >
              <LabelList
                dataKey="weightText"
                position="right"
                offset={10}
                style={{
                  fill: "var(--color-ink-primary)",
                  fontSize: 12,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
