import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Shield,
  TrendingUp,
} from "lucide-react";
import type {
  RetirementCorrectionLeversDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  buildBridgeLiquiditySentence,
  buildSolvencySentence,
  buildWithdrawalAndStressSentence,
  formatTaxPillLabel,
} from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface RetirementDiagnosticCardProps {
  readonly projection: RetirementScenarioProjectionDto | null;
  readonly isLoading?: boolean;
}

const BORDER_BY_STATUS = {
  surplus: "border-l-positive",
  tight: "border-l-warning",
  depleted: "border-l-negative",
} as const;

function DepletedLeversPanel({
  horizonAge,
  levers,
}: {
  readonly horizonAge: number;
  readonly levers: RetirementCorrectionLeversDto;
}) {
  const contributionText =
    levers.extraMonthlyContributionCents !== null
      ? `+${formatCentsToEur(levers.extraMonthlyContributionCents)}/mes`
      : "No aplicable";
  const expenseText =
    levers.monthlyExpenseReductionCents !== null
      ? `-${formatCentsToEur(levers.monthlyExpenseReductionCents)}/mes`
      : "Insuficiente por sí sola";
  const delayText =
    levers.extraRetirementYears !== null
      ? `+${levers.extraRetirementYears} ${levers.extraRetirementYears === 1 ? "año" : "años"}`
      : "Fuera de horizonte";

  return (
    <div className="mt-4 rounded-control border border-negative/25 bg-negative-soft/70 p-3.5 space-y-2.5">
      <p className="text-xs font-semibold text-negative-ink">
        Palancas orientativas para cubrir hasta los {horizonAge} años (elige una):
      </p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-control border border-negative/20 bg-surface p-2.5">
          <p className="text-[11px] font-medium text-ink-secondary">Aportar más</p>
          <p className="mt-0.5 font-display text-sm font-bold text-ink-primary tabular-nums">
            {contributionText}
          </p>
        </div>
        <div className="rounded-control border border-negative/20 bg-surface p-2.5">
          <p className="text-[11px] font-medium text-ink-secondary">
            Reducir gasto en retiro
          </p>
          <p className="mt-0.5 font-display text-sm font-bold text-ink-primary tabular-nums">
            {expenseText}
          </p>
        </div>
        <div className="rounded-control border border-negative/20 bg-surface p-2.5">
          <p className="text-[11px] font-medium text-ink-secondary">
            Retrasar retiro
          </p>
          <p className="mt-0.5 font-display text-sm font-bold text-ink-primary tabular-nums">
            {delayText}
          </p>
        </div>
      </div>
    </div>
  );
}

export function RetirementDiagnosticCard({
  projection,
  isLoading = false,
}: RetirementDiagnosticCardProps) {
  if (isLoading || projection === null) {
    return (
      <section
        role="status"
        aria-label="Cargando diagnóstico del plan"
        className="rounded-card border border-border bg-surface p-5 shadow-card space-y-3"
      >
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/5" />
      </section>
    );
  }

  const { solvency, bridgeLiquidity, withdrawalAndStress } =
    projection.diagnostic;
  const SolvencyIcon =
    solvency.status === "surplus"
      ? CheckCircle2
      : solvency.status === "tight"
        ? AlertTriangle
        : AlertCircle;
  const solvencyIconClass =
    solvency.status === "surplus"
      ? "text-positive"
      : solvency.status === "tight"
        ? "text-warning"
        : "text-negative";

  return (
    <section
      className={cn(
        "rounded-card border border-border border-l-4 bg-surface p-5 shadow-card",
        BORDER_BY_STATUS[solvency.status],
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            Diagnóstico del plan
          </h2>
          {solvency.status === "depleted" && (
            <span className="rounded-full bg-negative-soft px-2 py-0.5 text-[11px] font-semibold text-negative-ink">
              Capital insuficiente
            </span>
          )}
          {solvency.status === "tight" && (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-ink">
              Margen ajustado
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-action/20 bg-action-soft/60 px-2.5 py-1 text-xs font-medium text-brand tabular-nums">
          <Info className="h-3.5 w-3.5 shrink-0 text-action" />
          {formatTaxPillLabel(projection.withdrawalTaxRateBps)}
        </span>
      </div>

      <ul className="mt-3.5 space-y-2 text-[13px] leading-5 text-ink-primary tabular-nums">
        <li className="flex items-start gap-2.5">
          <SolvencyIcon
            className={cn("mt-0.5 h-4 w-4 shrink-0", solvencyIconClass)}
          />
          <span>{buildSolvencySentence(solvency)}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>{buildBridgeLiquiditySentence(bridgeLiquidity)}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-positive" />
          <span>{buildWithdrawalAndStressSentence(withdrawalAndStress)}</span>
        </li>
      </ul>

      {solvency.status === "depleted" && solvency.levers !== null && (
        <DepletedLeversPanel
          horizonAge={solvency.horizonAge}
          levers={solvency.levers}
        />
      )}
    </section>
  );
}
