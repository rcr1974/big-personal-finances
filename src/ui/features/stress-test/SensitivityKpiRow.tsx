import type {
  StressTestRunwayDto,
  StressTestSensitivityResultDto,
} from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import {
  PercentBadge,
  type PercentBadgeVariant,
} from "@/ui/components/PercentBadge";
import {
  countTotalAccounts,
  formatRunwayMonths,
  formatRunwayYears,
} from "@/ui/features/stress-test/stress-test.helpers";

export interface SensitivityKpiRowProps {
  readonly sensitivity?: StressTestSensitivityResultDto | undefined;
  readonly runway?: StressTestRunwayDto | undefined;
  readonly isLoading?: boolean;
}

function getImpactTone(impactCents: number): KpiCardTone {
  if (impactCents < 0) {
    return "negative";
  }
  if (impactCents > 0) {
    return "positive";
  }
  return "default";
}

function getDrawdownBadgeVariant(drawdownBps: number): PercentBadgeVariant {
  if (drawdownBps < 0) {
    return "negative";
  }
  if (drawdownBps > 0) {
    return "positive";
  }
  return "neutral";
}

export function SensitivityKpiRow({
  sensitivity,
  runway,
  isLoading = false,
}: SensitivityKpiRowProps) {
  if (isLoading || sensitivity === undefined || runway === undefined) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Patrimonio analizado" value="" isLoading />
        <KpiCard title="Pérdida temporal estimada" value="" isLoading />
        <KpiCard title="Patrimonio en escenario" value="" isLoading />
        <KpiCard title="Colchón de liquidez" value="" isLoading />
      </div>
    );
  }

  const accountsCount = countTotalAccounts(sensitivity.buckets);
  const vehiclesCount = sensitivity.vehicles.length;
  const accountsLabel =
    accountsCount === 1 ? "1 cuenta" : `${accountsCount} cuentas`;
  const vehiclesLabel =
    vehiclesCount === 1
      ? "1 vehículo activo"
      : `${vehiclesCount} vehículos activos`;

  const runwayYears = formatRunwayYears(runway.runwayMonthsTenths);
  const safetyEur = formatCentsToEur(runway.safetyBucketCents);
  const runwaySubtitle =
    runwayYears !== null
      ? `${runwayYears} de gasto · Cubo Seguridad: ${safetyEur}`
      : `Sin gasto de referencia · Cubo Seguridad: ${safetyEur}`;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Patrimonio analizado"
        value={formatCentsToEur(sensitivity.analyzedPortfolioCents)}
        subtitle={`${accountsLabel} · ${vehiclesLabel}`}
      />
      <KpiCard
        title="Pérdida temporal estimada"
        value={formatCentsToEur(sensitivity.estimatedImpactCents, {
          showSign: sensitivity.estimatedImpactCents !== 0,
        })}
        tone={getImpactTone(sensitivity.estimatedImpactCents)}
        badge={
          <PercentBadge
            variant={getDrawdownBadgeVariant(sensitivity.estimatedDrawdownBps)}
          >
            {formatBpsToPercent(sensitivity.estimatedDrawdownBps, {
              decimals: 1,
              showSign: sensitivity.estimatedDrawdownBps !== 0,
            })}
          </PercentBadge>
        }
        subtitle={`Escenario: ${formatBpsToPercent(sensitivity.shockBps, { decimals: 1 })} MSCI World (EUR)`}
      />
      <KpiCard
        title="Patrimonio en escenario"
        value={formatCentsToEur(sensitivity.postStressPortfolioCents)}
        subtitle={`Efectivo sin riesgo de mercado: ${formatCentsToEur(sensitivity.cashAccountsTotalCents)}`}
      />
      <KpiCard
        title="Colchón de liquidez"
        value={formatRunwayMonths(runway.runwayMonthsTenths)}
        subtitle={runwaySubtitle}
      />
    </div>
  );
}
