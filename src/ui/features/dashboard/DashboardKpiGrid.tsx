import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import {
  formatCentsToEur,
  formatRatioToPercent,
  formatYearMonthLong,
} from "@/shared/formatters";
import { KpiCard } from "@/ui/components/KpiCard";
import { PercentBadge } from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import {
  getDeltaBadgeVariant,
  getSavingsTone,
} from "@/ui/features/dashboard/utils";

type DashboardKpisDto = GetDashboardSnapshotResponseDto["kpis"];

function renderNetWorthBadge(kpis: DashboardKpisDto | undefined) {
  if (
    kpis === undefined ||
    (!kpis.hasEstimatedValues && kpis.netWorthMoMDeltaRatio === null)
  ) {
    return undefined;
  }
  return (
    <div className="flex items-center gap-1.5">
      {kpis.hasEstimatedValues && <Badge variant="neutral">Est.</Badge>}
      {kpis.netWorthMoMDeltaRatio !== null && (
        <PercentBadge
          variant={getDeltaBadgeVariant(kpis.netWorthMoMDeltaRatio)}
        >
          {formatRatioToPercent(kpis.netWorthMoMDeltaRatio, { showSign: true })}
        </PercentBadge>
      )}
    </div>
  );
}

function formatNetWorthSubtitle(
  kpis: DashboardKpisDto | undefined,
): string | undefined {
  if (kpis === undefined) {
    return undefined;
  }
  return kpis.netWorthMoMDeltaCents !== null
    ? `${formatCentsToEur(kpis.netWorthMoMDeltaCents, { showSign: true })} vs. mes anterior`
    : "Sin mes anterior de referencia";
}

function formatLiquiditySubtitle(
  kpis: DashboardKpisDto | undefined,
): string | undefined {
  if (kpis === undefined) {
    return undefined;
  }
  return kpis.liquidityShareRatio !== null
    ? `${formatRatioToPercent(kpis.liquidityShareRatio)} del patrimonio`
    : "Sin patrimonio positivo";
}

function formatSavingsSubtitle(
  kpis: DashboardKpisDto | undefined,
): string | undefined {
  if (kpis === undefined) {
    return undefined;
  }
  if (kpis.savingsReferenceMonth === null) {
    return "Sin flujos registrados todavía";
  }
  const suffix = kpis.isSavingsMonthClosed ? "" : " (en curso)";
  return `${formatYearMonthLong(kpis.savingsReferenceMonth)}${suffix}`;
}

export interface DashboardKpiGridProps {
  kpis: DashboardKpisDto | undefined;
  isLoading: boolean;
}

export function DashboardKpiGrid({ kpis, isLoading }: DashboardKpiGridProps) {
  const liquidityBadge =
    kpis?.liquidityShareRatio !== null &&
    kpis?.liquidityShareRatio !== undefined ? (
      <PercentBadge variant="neutral">
        {formatRatioToPercent(kpis.liquidityShareRatio)}
      </PercentBadge>
    ) : undefined;

  const portfolioBadge =
    kpis?.portfolioGainLossRatio !== null &&
    kpis?.portfolioGainLossRatio !== undefined ? (
      <PercentBadge variant={getDeltaBadgeVariant(kpis.portfolioGainLossRatio)}>
        {formatRatioToPercent(kpis.portfolioGainLossRatio, { showSign: true })}
      </PercentBadge>
    ) : undefined;

  const savingsBadge =
    kpis?.savingsRateRatio !== null && kpis?.savingsRateRatio !== undefined ? (
      <PercentBadge variant={getDeltaBadgeVariant(kpis.savingsRateRatio)}>
        {formatRatioToPercent(kpis.savingsRateRatio)}
      </PercentBadge>
    ) : undefined;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Patrimonio neto"
        value={kpis !== undefined ? formatCentsToEur(kpis.netWorthCents) : ""}
        badge={renderNetWorthBadge(kpis)}
        subtitle={formatNetWorthSubtitle(kpis)}
        isLoading={isLoading}
      />
      <KpiCard
        title="Liquidez"
        value={kpis !== undefined ? formatCentsToEur(kpis.liquidityCents) : ""}
        badge={liquidityBadge}
        subtitle={formatLiquiditySubtitle(kpis)}
        isLoading={isLoading}
      />
      <KpiCard
        title="Cartera"
        value={kpis !== undefined ? formatCentsToEur(kpis.portfolioCents) : ""}
        badge={portfolioBadge}
        subtitle={
          kpis !== undefined
            ? `${formatCentsToEur(kpis.portfolioGainLossCents, { showSign: true })} acumulado`
            : undefined
        }
        isLoading={isLoading}
      />
      <KpiCard
        title="Ahorro del mes"
        value={
          kpis !== undefined
            ? formatCentsToEur(kpis.monthlySavingsCents, { showSign: true })
            : ""
        }
        tone={
          kpis !== undefined ? getSavingsTone(kpis.monthlySavingsCents) : "default"
        }
        badge={savingsBadge}
        subtitle={formatSavingsSubtitle(kpis)}
        isLoading={isLoading}
      />
    </div>
  );
}
