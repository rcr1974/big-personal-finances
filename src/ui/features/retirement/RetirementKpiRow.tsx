import type {
  RetirementComparisonDeltaDto,
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { formatCentsToEur } from "@/shared/formatters";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import {
  formatCoveredMonths,
  formatSwrPercent,
  formatTaxKpiSubtitle,
} from "@/ui/features/retirement/retirement.helpers";
import { cn } from "@/ui/lib/utils";

export interface RetirementKpiRowProps {
  readonly draft: RetirementScenarioParamsDto | null;
  readonly projection: RetirementScenarioProjectionDto | null;
  readonly comparisonDelta: RetirementComparisonDeltaDto | null;
  readonly isLoading?: boolean;
}

function DeltaPill({ cents }: { readonly cents: number }) {
  const isPositive = cents >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        isPositive
          ? "bg-positive-soft text-positive-ink"
          : "bg-negative-soft text-negative-ink",
      )}
    >
      {formatCentsToEur(cents, { showSign: true })} vs. B
    </span>
  );
}

export function RetirementKpiRow({
  draft,
  projection,
  comparisonDelta,
  isLoading = false,
}: RetirementKpiRowProps) {
  if (isLoading || draft === null || projection === null) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Capital al retiro" value="" isLoading />
        <KpiCard title="Remanente final" value="" isLoading />
        <KpiCard title="Pico tasa retirada" value="" isLoading />
        <KpiCard title="Colchón Cubo 1 puente" value="" isLoading />
      </div>
    );
  }

  const { bridgeLiquidity, withdrawalAndStress } = projection.diagnostic;
  const swrPrimaryValue =
    projection.peakSwrBridgeBps !== null
      ? `${formatSwrPercent(projection.peakSwrBridgeBps)} puente`
      : projection.peakSwrPostPensionBps !== null
        ? `${formatSwrPercent(projection.peakSwrPostPensionBps)} retiro`
        : "0,0%";

  const swrSubtitle =
    projection.peakSwrBridgeBps !== null &&
    projection.peakSwrPostPensionBps !== null
      ? `${formatSwrPercent(projection.peakSwrPostPensionBps)} tras pensión a los ${draft.publicPensionStartAge}`
      : "Retirada bruta / capital inicial";

  const swrTone: KpiCardTone =
    withdrawalAndStress.swrStatus === "high" ? "negative" : "default";

  const bridgeValue =
    bridgeLiquidity.status === "not_applicable"
      ? "Sin puente"
      : bridgeLiquidity.coveredMonthsTenths !== null
        ? formatCoveredMonths(bridgeLiquidity.coveredMonthsTenths)
        : "Cubierto";

  const bridgeTone: KpiCardTone =
    bridgeLiquidity.status === "strong"
      ? "positive"
      : bridgeLiquidity.status === "insufficient"
        ? "negative"
        : "default";

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title={`Capital al retiro (${draft.targetRetirementAge} años)`}
        value={formatCentsToEur(projection.capitalAtRetirementCents)}
        subtitle="Aportado + crecimiento real"
        badge={
          comparisonDelta !== null &&
          comparisonDelta.capitalAtRetirementDeltaCents !== 0 ? (
            <DeltaPill cents={comparisonDelta.capitalAtRetirementDeltaCents} />
          ) : undefined
        }
      />

      <KpiCard
        title={`Remanente a los ${draft.horizonAge} años`}
        value={formatCentsToEur(projection.finalCapitalCents)}
        tone={projection.isSustainable ? "default" : "negative"}
        subtitle={formatTaxKpiSubtitle(projection.withdrawalTaxRateBps)}
        badge={
          comparisonDelta !== null ? (
            <DeltaPill cents={comparisonDelta.finalCapitalDeltaCents} />
          ) : undefined
        }
      />

      <KpiCard
        title="Pico tasa retirada (SWR)"
        value={swrPrimaryValue}
        tone={swrTone}
        subtitle={swrSubtitle}
      />

      <KpiCard
        title="Colchón Cubo 1 puente"
        value={bridgeValue}
        tone={bridgeTone}
        subtitle={
          bridgeLiquidity.status === "not_applicable"
            ? "Pensión desde el inicio"
            : "Sobre déficit medio puente"
        }
      />
    </div>
  );
}
