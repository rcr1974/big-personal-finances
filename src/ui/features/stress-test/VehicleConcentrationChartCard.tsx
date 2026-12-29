import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StressTestVehicleImpactDto } from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import { ChartTooltip } from "@/ui/components/ChartTooltip";
import {
  type VehicleConcentrationChartDatum,
  buildVehicleConcentrationData,
} from "@/ui/features/stress-test/stress-test-charts.helpers";
import { getStressBucketShortLabel } from "@/ui/features/stress-test/stress-test.helpers";

function VehicleConcentrationTooltipContent({
  active,
  datum,
}: {
  readonly active?: boolean | undefined;
  readonly datum?: VehicleConcentrationChartDatum | undefined;
}) {
  if (!active || datum === undefined) {
    return null;
  }
  const { vehicle } = datum;
  return (
    <ChartTooltip
      title={vehicle.vehicleName}
      subtitle={`Cubo: ${getStressBucketShortLabel(vehicle.bucketKey)}`}
      items={[
        {
          label: "Peso en la pérdida",
          value: formatBpsToPercent(vehicle.lossContributionBps, { decimals: 1 }),
          color: datum.isWarningHighlight ? "var(--color-warning)" : "var(--color-negative)",
        },
        {
          label: "Pérdida estimada",
          value: formatCentsToEur(vehicle.estimatedImpactCents),
          valueClassName: "text-negative",
        },
        {
          label: "Caída estimada",
          value: formatBpsToPercent(vehicle.estimatedShockBps, { decimals: 1 }),
        },
      ]}
      {...(datum.isWarningHighlight
        ? { footer: { label: "Aviso de riesgo", value: "Caída > 10% en cubo conservador" } }
        : {})}
    />
  );
}

export interface VehicleConcentrationChartCardProps {
  readonly vehicles: readonly StressTestVehicleImpactDto[];
  readonly totalImpactCents: number;
  readonly topTwoLossShareBps: number;
  readonly isLoading?: boolean;
}

export function VehicleConcentrationChartCard({
  vehicles,
  totalImpactCents,
  topTwoLossShareBps,
  isLoading = false,
}: VehicleConcentrationChartCardProps) {
  const data = buildVehicleConcentrationData(vehicles, 6);
  const maxShare = data.reduce(
    (highest, item) => Math.max(highest, item.lossContributionBps),
    1000,
  );
  const chartHeight = Math.max(200, data.length * 38);
  const totalImpactLabel = formatCentsToEur(totalImpactCents, {
    showSign: totalImpactCents > 0,
  });
  const topTwoLabel = formatBpsToPercent(topTwoLossShareBps, { decimals: 1 });

  return (
    <ChartCard
      title="Concentración de riesgo por vehículo"
      subtitle={`Top contribuidores a la pérdida total en EUR (${totalImpactLabel})`}
      isLoading={isLoading}
      isEmpty={data.length === 0}
      heightClass="h-auto"
      emptyState={
        <p className="py-8 text-center text-[13px] text-ink-secondary">
          Ningún vehículo registra pérdidas estimadas en este escenario.
        </p>
      }
      legend={
        topTwoLossShareBps > 0 ? (
          <p className="w-full text-left text-xs text-ink-secondary tabular-nums">
            {`Los 2 primeros vehículos explican el ${topTwoLabel} de la caída estimada de la cartera.`}
          </p>
        ) : undefined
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
            margin={{ top: 8, right: 126, bottom: 8, left: 4 }}
            barCategoryGap="28%"
          >
            <XAxis type="number" hide domain={[0, maxShare]} />
            <YAxis
              type="category"
              dataKey="vehicleName"
              width={158}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--color-ink-primary)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--color-surface-subtle)", opacity: 0.6 }}
              content={(props) => (
                <VehicleConcentrationTooltipContent
                  active={props.active}
                  datum={props.payload?.[0]?.payload as VehicleConcentrationChartDatum | undefined}
                />
              )}
            />
            <Bar dataKey="lossContributionBps" name="Peso en la pérdida" radius={[0, 4, 4, 0]} barSize={10} minPointSize={4}>
              {data.map((entry) => (
                <Cell
                  key={entry.vehicleId}
                  fill={entry.isWarningHighlight ? "var(--color-warning)" : "var(--color-negative)"}
                />
              ))}
              <LabelList
                dataKey="valueLabel"
                position="right"
                offset={10}
                style={{ fill: "var(--color-negative)", fontSize: 11, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
