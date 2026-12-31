import type { BucketsOverviewResponseDto } from "@/shared/contracts/buckets.contract";
import {
  formatBpsToPercent,
  formatBpsToPercentagePoints,
  formatCentsToEur,
  formatKidHundredths,
} from "@/shared/formatters";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import { Badge } from "@/ui/components/ui/badge";
import { BUCKET_ORDER_NUMBER } from "@/ui/features/buckets/bucket-styles";

type BucketsOverviewKpisDto = BucketsOverviewResponseDto["kpis"];

function resolveYtdTone(bps: number | null | undefined): KpiCardTone {
  if (bps === null || bps === undefined || bps === 0) {
    return "default";
  }
  return bps > 0 ? "positive" : "negative";
}

function formatMaxDeviationSubtitle(
  kpis: BucketsOverviewKpisDto | undefined,
): string {
  if (
    kpis === undefined ||
    kpis.maxAbsDeviationBucketKey === null ||
    kpis.maxAbsDeviationBps === null
  ) {
    return "Sin desviaciones registradas";
  }
  const formattedPp = formatBpsToPercentagePoints(kpis.maxAbsDeviationBps, {
    showSign: true,
    decimals: 2,
  });
  return `Desviación máx. ${formattedPp} en Cubo ${BUCKET_ORDER_NUMBER[kpis.maxAbsDeviationBucketKey]}`;
}

function formatAccountsSubtitle(
  kpis: BucketsOverviewKpisDto | undefined,
): string | undefined {
  if (kpis === undefined) {
    return undefined;
  }
  const accountsNoun = kpis.activeAccountsCount === 1 ? "cuenta" : "cuentas";
  const vehiclesNoun =
    kpis.activeVehiclesCount === 1 ? "vehículo activo" : "vehículos activos";
  return `${kpis.activeAccountsCount} ${accountsNoun} · ${kpis.activeVehiclesCount} ${vehiclesNoun}`;
}

function formatYtdSubtitle(
  kpis: BucketsOverviewKpisDto | undefined,
): string | undefined {
  if (kpis === undefined) {
    return undefined;
  }
  const label = kpis.ytdGainLossCents < 0 ? "pérdida neta" : "ganancia neta";
  return `${formatCentsToEur(kpis.ytdGainLossCents, { showSign: true })} ${label}`;
}

export interface BucketsKpiGridProps {
  kpis: BucketsOverviewKpisDto | undefined;
  isLoading: boolean;
}

export function BucketsKpiGrid({ kpis, isLoading }: BucketsKpiGridProps) {
  const rebalanceBadge =
    kpis === undefined ? undefined : kpis.rebalanceRequiredCount > 0 ? (
      <Badge variant="warning">Rebalancear</Badge>
    ) : (
      <Badge variant="positive">En rango</Badge>
    );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Patrimonio total"
        value={formatCentsToEur(kpis?.totalPositiveAssetsCents ?? 0)}
        subtitle={formatAccountsSubtitle(kpis)}
        isLoading={isLoading}
      />

      <KpiCard
        title="Estado de rebalanceo"
        value={`${kpis?.rebalanceRequiredCount ?? 0} de 4 cubos`}
        subtitle={formatMaxDeviationSubtitle(kpis)}
        badge={rebalanceBadge}
        isLoading={isLoading}
      />

      <KpiCard
        title="Riesgo medio (KID)"
        value={formatKidHundredths(kpis?.weightedKidHundredths ?? null, {
          decimals: 2,
        })}
        subtitle={
          kpis !== undefined
            ? `Cobertura ${formatBpsToPercent(kpis.kidCoverageBps, { decimals: 1 })} del patrimonio`
            : undefined
        }
        isLoading={isLoading}
      />

      <KpiCard
        title={`Rentabilidad YTD (${kpis?.ytdYear ?? ""})`}
        value={formatBpsToPercent(kpis?.ytdReturnBps ?? null, {
          showSign: true,
          decimals: 2,
        })}
        tone={resolveYtdTone(kpis?.ytdReturnBps)}
        subtitle={formatYtdSubtitle(kpis)}
        isLoading={isLoading}
      />
    </div>
  );
}
