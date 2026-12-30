import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Droplet,
  Shield,
} from "lucide-react";
import type {
  RetirementComparisonDeltaDto,
  RetirementCorrectionLeversDto,
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { formatPrintSwrSummary } from "@/ui/features/retirement/print/retirement-print.helpers";
import {
  buildBridgeLiquiditySentence,
  buildSolvencySentence,
  buildWithdrawalAndStressSentence,
} from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface PrintRetirementSummaryProps {
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly projectionA: RetirementScenarioProjectionDto;
  readonly comparisonDelta: RetirementComparisonDeltaDto | null;
}

function PrintLeversSummary({
  horizonAge,
  levers,
}: {
  readonly horizonAge: number;
  readonly levers: RetirementCorrectionLeversDto;
}) {
  const extraContrib =
    levers.extraMonthlyContributionCents !== null
      ? `+${formatCentsToEur(levers.extraMonthlyContributionCents)}/mes`
      : "No aplicable";
  const expenseCut =
    levers.monthlyExpenseReductionCents !== null
      ? `-${formatCentsToEur(levers.monthlyExpenseReductionCents)}/mes`
      : "Insuficiente por sí sola";
  const extraYears =
    levers.extraRetirementYears !== null
      ? `+${levers.extraRetirementYears} ${levers.extraRetirementYears === 1 ? "año" : "años"}`
      : "Fuera de horizonte";

  return (
    <div className="mt-3 rounded-control border border-negative/25 bg-negative-soft/60 p-3 space-y-2">
      <p className="text-[11px] font-semibold text-negative-ink">
        Palancas orientativas para cubrir hasta los {horizonAge} años (elige una):
      </p>
      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
        <div className="rounded-sm border border-negative/20 bg-surface px-2.5 py-1.5">
          <p className="text-[10px] text-ink-secondary">Aportar más</p>
          <p className="font-display font-bold text-ink-primary">{extraContrib}</p>
        </div>
        <div className="rounded-sm border border-negative/20 bg-surface px-2.5 py-1.5">
          <p className="text-[10px] text-ink-secondary">Reducir gasto</p>
          <p className="font-display font-bold text-ink-primary">{expenseCut}</p>
        </div>
        <div className="rounded-sm border border-negative/20 bg-surface px-2.5 py-1.5">
          <p className="text-[10px] text-ink-secondary">Retrasar retiro</p>
          <p className="font-display font-bold text-ink-primary">{extraYears}</p>
        </div>
      </div>
    </div>
  );
}

function PrintDiagnosticBox({
  projectionA,
  comparisonDelta,
}: {
  readonly projectionA: RetirementScenarioProjectionDto;
  readonly comparisonDelta: RetirementComparisonDeltaDto | null;
}) {
  const { solvency, bridgeLiquidity, withdrawalAndStress } =
    projectionA.diagnostic;
  const SolvencyIcon =
    solvency.status === "surplus"
      ? CheckCircle2
      : solvency.status === "tight"
        ? AlertTriangle
        : AlertCircle;
  const iconClass =
    solvency.status === "surplus"
      ? "text-positive"
      : solvency.status === "tight"
        ? "text-warning"
        : "text-negative";

  const deltaSuffix =
    comparisonDelta !== null
      ? ` (${formatCentsToEur(comparisonDelta.finalCapitalDeltaCents, { showSign: true })} frente al Escenario B)`
      : "";

  return (
    <section
      aria-label="Diagnóstico del plan"
      className="rounded-control border border-border bg-surface p-4 break-inside-avoid"
    >
      <ul className="space-y-2 text-xs leading-5 text-ink-primary tabular-nums">
        <li className="flex items-start gap-2.5">
          <SolvencyIcon className={cn("mt-0.5 h-4 w-4 shrink-0", iconClass)} />
          <span>
            {buildSolvencySentence(solvency)}
            {deltaSuffix}
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <Droplet className="mt-0.5 h-4 w-4 shrink-0 text-action" />
          <span>{buildBridgeLiquiditySentence(bridgeLiquidity)}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>{buildWithdrawalAndStressSentence(withdrawalAndStress)}</span>
        </li>
      </ul>

      {solvency.status === "depleted" && solvency.levers !== null && (
        <PrintLeversSummary
          horizonAge={solvency.horizonAge}
          levers={solvency.levers}
        />
      )}
    </section>
  );
}

export function PrintRetirementSummary({
  scenarioA,
  projectionA,
  comparisonDelta,
}: PrintRetirementSummaryProps) {
  const swrLabel = formatPrintSwrSummary(
    projectionA.peakSwrBridgeBps,
    projectionA.peakSwrPostPensionBps,
  );
  const stressValue =
    projectionA.stressTest !== null
      ? `${formatBpsToPercent(projectionA.stressTest.survivalProbabilityBps, { decimals: 0 })} (${formatCentsToEur(projectionA.stressTest.p50FinalCapitalCents)})`
      : "No calculado";

  const finalValueClass =
    projectionA.diagnostic.solvency.status === "surplus"
      ? "text-positive-text"
      : projectionA.diagnostic.solvency.status === "depleted"
        ? "text-negative"
        : "text-ink-primary";

  return (
    <div className="space-y-4">
      <PrintDiagnosticBox
        projectionA={projectionA}
        comparisonDelta={comparisonDelta}
      />

      <section
        aria-label="Indicadores clave del plan de jubilación"
        className="grid grid-cols-4 gap-3 break-inside-avoid"
      >
        <div className="rounded-control border border-border bg-surface p-3.5">
          <p className="text-[11px] leading-4 text-ink-secondary">
            Capital al retiro ({scenarioA.targetRetirementAge} años)
          </p>
          <p className="mt-1.5 font-display text-base font-bold text-ink-primary tabular-nums">
            {formatCentsToEur(projectionA.capitalAtRetirementCents)}
          </p>
        </div>

        <div className="rounded-control border border-border bg-surface p-3.5">
          <p className="text-[11px] leading-4 text-ink-secondary">
            Remanente a los {scenarioA.horizonAge} años
          </p>
          <p
            className={cn(
              "mt-1.5 font-display text-base font-bold tabular-nums",
              finalValueClass,
            )}
          >
            {formatCentsToEur(projectionA.finalCapitalCents)}
          </p>
        </div>

        <div className="rounded-control border border-border bg-surface p-3.5">
          <p className="text-[11px] leading-4 text-ink-secondary">
            Pico SWR puente / pensión
          </p>
          <p className="mt-1.5 font-display text-base font-bold text-ink-primary tabular-nums">
            {swrLabel}
          </p>
        </div>

        <div className="rounded-control border border-border bg-surface p-3.5">
          <p className="text-[11px] leading-4 text-ink-secondary">
            Supervivencia estrés (P50)
          </p>
          <p className="mt-1.5 font-display text-sm font-bold text-ink-primary tabular-nums">
            {stressValue}
          </p>
        </div>
      </section>
    </div>
  );
}
