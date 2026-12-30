import { RefreshCw } from "lucide-react";
import { useState } from "react";
import type { RetirementStressStatus } from "@/shared/contracts/enums.contract";
import type { RetirementStressResultDto } from "@/shared/contracts/retirement.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { InlineBanner } from "@/ui/components/InlineBanner";
import { Button } from "@/ui/components/ui/button";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { RetirementAccordionCard } from "@/ui/features/retirement/RetirementAccordionCard";
import { formatTaxRatePercent } from "@/ui/features/retirement/retirement.helpers";
import { RetirementStressFanChart } from "@/ui/features/retirement/stress/RetirementStressFanChart";
import { cn } from "@/ui/lib/utils";

export interface StressTestAccordionProps {
  readonly stressTest: RetirementStressResultDto | null;
  readonly stressStatus: RetirementStressStatus | null;
  readonly withdrawalTaxRateBps: number;
  readonly horizonAge: number;
  readonly targetRetirementAge: number;
  readonly publicPensionStartAge: number;
  readonly isLoading: boolean;
  readonly isRefreshing: boolean;
  readonly error: string | null;
  readonly onRequestStress: () => void;
  readonly onRecalculate: () => void;
}

const STRESS_STATUS_META: Record<
  RetirementStressStatus,
  { readonly label: string; readonly className: string }
> = {
  robust: {
    label: "Robusta",
    className: "bg-positive-soft text-positive-ink",
  },
  moderate: {
    label: "Moderada",
    className: "bg-warning-soft text-warning-ink",
  },
  fragile: {
    label: "Frágil",
    className: "bg-negative-soft text-negative-ink",
  },
};

function StressMiniKpiGrid({
  stressTest,
  stressStatus,
  horizonAge,
}: {
  readonly stressTest: RetirementStressResultDto;
  readonly stressStatus: RetirementStressStatus | null;
  readonly horizonAge: number;
}) {
  const statusMeta =
    stressStatus !== null ? STRESS_STATUS_META[stressStatus] : null;
  const isP10Depleted = stressTest.p10DepletionAge !== null;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div className="rounded-control border border-border bg-surface-subtle/40 p-3.5 space-y-1.5">
        <p className="text-xs text-ink-secondary">
          Probabilidad de supervivencia ({horizonAge} años)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xl font-bold text-ink-primary tabular-nums">
            {formatBpsToPercent(stressTest.survivalProbabilityBps, {
              decimals: 1,
            })}
          </span>
          {statusMeta !== null && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                statusMeta.className,
              )}
            >
              {statusMeta.label}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-control border border-border bg-surface-subtle/40 p-3.5 space-y-1.5">
        <p className="text-xs text-ink-secondary">Capital mediano (P50)</p>
        <p className="font-display text-xl font-bold text-ink-primary tabular-nums">
          {formatCentsToEur(stressTest.p50FinalCapitalCents)}
        </p>
      </div>

      <div className="rounded-control border border-border bg-surface-subtle/40 p-3.5 space-y-1.5">
        <p className="text-xs text-ink-secondary">Escenario adverso (P10)</p>
        <p
          className={cn(
            "font-display text-lg font-bold tabular-nums",
            isP10Depleted ? "text-negative" : "text-ink-primary",
          )}
        >
          {isP10Depleted
            ? `Agotado a los ${stressTest.p10DepletionAge} años`
            : formatCentsToEur(stressTest.p10FinalCapitalCents)}
        </p>
      </div>
    </div>
  );
}

function StressLoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Ejecutando prueba de estrés Monte Carlo"
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 w-full rounded-control" />
        <Skeleton className="h-20 w-full rounded-control" />
        <Skeleton className="h-20 w-full rounded-control" />
      </div>
      <Skeleton className="h-64 w-full rounded-control" />
    </div>
  );
}

function formatGroupedInteger(value: number): string {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function StressTestAccordion({
  stressTest,
  stressStatus,
  withdrawalTaxRateBps,
  horizonAge,
  targetRetirementAge,
  publicPensionStartAge,
  isLoading,
  isRefreshing,
  error,
  onRequestStress,
  onRecalculate,
}: StressTestAccordionProps) {
  const [open, setOpen] = useState(false);

  const subtitle =
    stressTest !== null
      ? `${formatGroupedInteger(stressTest.iterations)} simulaciones · Semilla fija · Volatilidad cubos ${formatBpsToPercent(stressTest.annualVolatilityBps, { decimals: 1 })}`
      : "Disponible bajo demanda · 1.500 simulaciones con semilla fija";

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen && stressTest === null) {
      onRequestStress();
    }
  }

  return (
    <RetirementAccordionCard
      title="Prueba de estrés Monte Carlo (determinista)"
      subtitle={subtitle}
      open={open}
      onToggle={handleToggle}
      headerAction={
        open ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLoading || isRefreshing}
            onClick={onRecalculate}
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")}
            />
            Recalcular estrés
          </Button>
        ) : undefined
      }
    >
      {error !== null ? (
        <InlineBanner
          variant="error"
          title="No se pudo ejecutar la prueba de estrés"
          message={error}
          onRetry={onRecalculate}
        />
      ) : isLoading ? (
        <StressLoadingSkeleton />
      ) : stressTest === null ? (
        <p className="text-xs text-ink-secondary">
          Corrige los parámetros del plan para ejecutar la simulación Monte
          Carlo.
        </p>
      ) : (
        <div className="space-y-4">
          <StressMiniKpiGrid
            stressTest={stressTest}
            stressStatus={stressStatus}
            horizonAge={horizonAge}
          />
          <RetirementStressFanChart
            fanSeries={stressTest.fanSeries}
            targetRetirementAge={targetRetirementAge}
            publicPensionStartAge={publicPensionStartAge}
            p10DepletionAge={stressTest.p10DepletionAge}
          />
          <p className="text-xs leading-4.5 text-ink-muted">
            Simulación paramétrica local con semilla fija y retención estimada
            del {formatTaxRatePercent(withdrawalTaxRateBps)} sobre plusvalías en
            cada rescate. No predice rentabilidades futuras.
          </p>
        </div>
      )}
    </RetirementAccordionCard>
  );
}
