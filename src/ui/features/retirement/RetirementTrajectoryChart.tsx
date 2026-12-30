import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatCentsCompactEur, formatCentsToEur } from "@/shared/formatters";
import { ChartCard } from "@/ui/components/ChartCard";
import {
  ChartTooltip,
  type ChartTooltipItem,
} from "@/ui/components/ChartTooltip";
import {
  type TrajectoryChartPoint,
  buildTrajectoryChartData,
  formatPhaseLabel,
  formatSwrPercent,
  formatTaxChartSubtitle,
} from "@/ui/features/retirement/retirement.helpers";

export interface RetirementTrajectoryChartProps {
  readonly draftA: RetirementScenarioParamsDto | null;
  readonly scenarioAName: string;
  readonly scenarioBName: string | null;
  readonly projectionA: RetirementScenarioProjectionDto | null;
  readonly projectionB: RetirementScenarioProjectionDto | null;
  readonly isLoading?: boolean;
  readonly error?: string | null;
  readonly onRetry?: () => void;
}

interface TooltipPayloadEntry {
  readonly payload?: TrajectoryChartPoint;
}

function TrajectoryTooltipContent({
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

  const items: ChartTooltipItem[] = [
    {
      label: "Escenario A",
      value: formatCentsToEur(point.capitalACents),
      color: "var(--color-brand)",
    },
  ];
  if (point.capitalBCents !== null) {
    items.push({
      label: "Escenario B",
      value: formatCentsToEur(point.capitalBCents),
      color: "var(--color-positive)",
    });
  }

  return (
    <ChartTooltip
      title={`Edad ${point.age} años (${formatPhaseLabel(point.phase).toLowerCase()})`}
      items={items}
      {...(point.swrABps !== null
        ? {
            footer: {
              label: "Retirada efectiva",
              value: `${formatSwrPercent(point.swrABps)} SWR`,
            },
          }
        : {})}
    />
  );
}

function TrajectoryLegend({
  scenarioAName,
  finalCapitalACents,
  scenarioBName,
  finalCapitalBCents,
}: {
  readonly scenarioAName: string;
  readonly finalCapitalACents: number;
  readonly scenarioBName: string | null;
  readonly finalCapitalBCents: number | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
      <span className="inline-flex items-center gap-2 font-medium text-brand">
        <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-brand" />
        Escenario A: {scenarioAName} ({formatCentsToEur(finalCapitalACents)})
      </span>
      {scenarioBName !== null && finalCapitalBCents !== null && (
        <span className="inline-flex items-center gap-2 font-medium text-positive-text">
          <span
            aria-hidden="true"
            className="h-0.5 w-4 border-t-2 border-dashed border-positive"
          />
          Escenario B: {scenarioBName} ({formatCentsToEur(finalCapitalBCents)})
        </span>
      )}
    </div>
  );
}

function TrajectoryChartCanvas({
  chartData,
  targetRetirementAge,
  publicPensionStartAge,
  showBridgeArea,
  showScenarioB,
}: {
  readonly chartData: readonly TrajectoryChartPoint[];
  readonly targetRetirementAge: number | null;
  readonly publicPensionStartAge: number | null;
  readonly showBridgeArea: boolean;
  readonly showScenarioB: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart
        data={[...chartData]}
        margin={{ top: 24, right: 12, left: 4, bottom: 4 }}
      >
        <defs>
          <linearGradient
            id="retirementScenarioAGradient"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="5%" stopColor="var(--color-action)" stopOpacity={0.14} />
            <stop offset="95%" stopColor="var(--color-action)" stopOpacity={0.01} />
          </linearGradient>
        </defs>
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
        <Tooltip content={<TrajectoryTooltipContent />} />
        {showBridgeArea &&
          targetRetirementAge !== null &&
          publicPensionStartAge !== null && (
            <ReferenceArea
              x1={targetRetirementAge}
              x2={publicPensionStartAge}
              fill="var(--color-warning-soft)"
              fillOpacity={0.7}
              label={{
                value: "Años puente",
                position: "insideTop",
                fill: "var(--color-warning-ink)",
                fontSize: 11,
              }}
            />
          )}
        {targetRetirementAge !== null && (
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
        )}
        {publicPensionStartAge !== null && (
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
        )}
        <Area
          type="monotone"
          dataKey="capitalACents"
          stroke="var(--color-brand)"
          strokeWidth={2.5}
          fill="url(#retirementScenarioAGradient)"
          isAnimationActive={false}
        />
        {showScenarioB && (
          <Line
            type="monotone"
            dataKey="capitalBCents"
            stroke="var(--color-positive)"
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            isAnimationActive={false}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function deriveTrajectoryViewModel(props: RetirementTrajectoryChartProps) {
  const { draftA, scenarioBName, projectionA, projectionB } = props;
  const hasComparison = projectionB !== null && scenarioBName !== null;
  const chartData =
    projectionA !== null
      ? buildTrajectoryChartData(
          projectionA.annualSeries,
          projectionB?.annualSeries ?? null,
        )
      : [];
  const taxBps =
    projectionA?.withdrawalTaxRateBps ?? draftA?.withdrawalTaxRateBps ?? 1900;
  const showBridgeArea =
    draftA !== null &&
    projectionA !== null &&
    projectionA.bridgeYearsCount > 0 &&
    draftA.publicPensionStartAge > draftA.targetRetirementAge;

  return {
    hasComparison,
    chartData,
    taxBps,
    showBridgeArea,
    title: hasComparison
      ? "Trayectoria patrimonial real (A vs. B)"
      : "Trayectoria patrimonial real",
    targetRetirementAge: draftA?.targetRetirementAge ?? null,
    publicPensionStartAge: draftA?.publicPensionStartAge ?? null,
    finalCapitalBCents: hasComparison ? projectionB.finalCapitalCents : null,
  };
}

export function RetirementTrajectoryChart(
  props: RetirementTrajectoryChartProps,
) {
  const { scenarioAName, scenarioBName, projectionA, isLoading, error, onRetry } =
    props;
  const vm = deriveTrajectoryViewModel(props);

  return (
    <ChartCard
      title={vm.title}
      subtitle={formatTaxChartSubtitle(vm.taxBps)}
      legend={
        projectionA !== null ? (
          <TrajectoryLegend
            scenarioAName={scenarioAName}
            finalCapitalACents={projectionA.finalCapitalCents}
            scenarioBName={vm.hasComparison ? scenarioBName : null}
            finalCapitalBCents={vm.finalCapitalBCents}
          />
        ) : undefined
      }
      heightClass="h-80"
      isLoading={isLoading ?? false}
      error={error ?? null}
      {...(onRetry !== undefined ? { onRetry } : {})}
    >
      <TrajectoryChartCanvas
        chartData={vm.chartData}
        targetRetirementAge={vm.targetRetirementAge}
        publicPensionStartAge={vm.publicPensionStartAge}
        showBridgeArea={vm.showBridgeArea}
        showScenarioB={vm.hasComparison}
      />
    </ChartCard>
  );
}
