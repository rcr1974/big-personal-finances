import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import type {
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatCentsCompactEur } from "@/shared/formatters";
import { buildTrajectoryChartData } from "@/ui/features/retirement/retirement.helpers";

export interface PrintRetirementTrajectoryChartProps {
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly scenarioAName: string;
  readonly scenarioBName: string | null;
  readonly projectionA: RetirementScenarioProjectionDto;
  readonly projectionB: RetirementScenarioProjectionDto | null;
}

export function PrintRetirementTrajectoryChart({
  scenarioA,
  scenarioAName,
  scenarioBName,
  projectionA,
  projectionB,
}: PrintRetirementTrajectoryChartProps) {
  const hasComparison = projectionB !== null && scenarioBName !== null;
  const chartData = buildTrajectoryChartData(
    projectionA.annualSeries,
    projectionB?.annualSeries ?? null,
  );
  const showBridgeArea =
    projectionA.bridgeYearsCount > 0 &&
    scenarioA.publicPensionStartAge > scenarioA.targetRetirementAge;

  const headingSuffix = hasComparison
    ? "Escenario A vs. B"
    : scenarioAName;

  return (
    <section className="rounded-control border border-border bg-surface p-4 break-inside-avoid">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-sm font-semibold text-ink-primary">
          Trayectoria patrimonial real ({scenarioA.currentAge}–
          {scenarioA.horizonAge} años) — {headingSuffix}
        </h2>
        <div className="flex items-center gap-4 text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5 font-medium text-brand">
            <span
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full bg-brand"
            />
            Escenario A
          </span>
          {hasComparison && (
            <span className="inline-flex items-center gap-1.5 font-medium text-positive-text">
              <span
                aria-hidden="true"
                className="h-0.5 w-4 border-t-2 border-dashed border-positive"
              />
              Escenario B
            </span>
          )}
        </div>
      </div>

      {chartData.length === 0 ? (
        <p className="py-8 text-center text-xs text-ink-muted">
          Sin serie anual disponible para representar la trayectoria.
        </p>
      ) : (
        <div className="flex justify-center overflow-x-auto">
          <ComposedChart
            width={680}
            height={210}
            data={[...chartData]}
            margin={{ top: 20, right: 14, left: 0, bottom: 2 }}
          >
            <defs>
              <linearGradient
                id="printRetirementScenarioAFill"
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
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--color-border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="age"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
            />
            <YAxis
              width={56}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "var(--color-ink-muted)" }}
              tickFormatter={(value: number) => formatCentsCompactEur(value)}
            />
            {showBridgeArea && (
              <ReferenceArea
                x1={scenarioA.targetRetirementAge}
                x2={scenarioA.publicPensionStartAge}
                fill="var(--color-action-soft)"
                fillOpacity={0.45}
                label={{
                  value: `Puente ${scenarioA.targetRetirementAge}–${scenarioA.publicPensionStartAge}`,
                  position: "insideTop",
                  fill: "var(--color-brand)",
                  fontSize: 10,
                }}
              />
            )}
            <ReferenceLine
              x={scenarioA.targetRetirementAge}
              stroke="var(--color-border-strong)"
              strokeDasharray="3 3"
              label={{
                value: `${scenarioA.targetRetirementAge} (Retiro)`,
                position: "top",
                fill: "var(--color-ink-secondary)",
                fontSize: 10,
              }}
            />
            <ReferenceLine
              x={scenarioA.publicPensionStartAge}
              stroke="var(--color-border-strong)"
              strokeDasharray="3 3"
              label={{
                value: `${scenarioA.publicPensionStartAge} (Pensión)`,
                position: "top",
                fill: "var(--color-ink-secondary)",
                fontSize: 10,
              }}
            />
            <Area
              type="monotone"
              dataKey="capitalACents"
              stroke="var(--color-brand)"
              strokeWidth={2}
              fill="url(#printRetirementScenarioAFill)"
              isAnimationActive={false}
            />
            {hasComparison && (
              <Line
                type="monotone"
                dataKey="capitalBCents"
                stroke="var(--color-positive)"
                strokeWidth={1.75}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </div>
      )}
    </section>
  );
}
