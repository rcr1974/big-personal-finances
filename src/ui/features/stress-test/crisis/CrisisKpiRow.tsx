import type {
  StressTestCrisisReplayResultDto,
  StressTestRunwayDto,
} from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import { KpiCard, type KpiCardTone } from "@/ui/components/KpiCard";
import {
  PercentBadge,
  type PercentBadgeVariant,
} from "@/ui/components/PercentBadge";
import { Badge } from "@/ui/components/ui/badge";
import {
  formatDeltaPp,
  formatRunwayVsRecovery,
} from "@/ui/features/stress-test/crisis/crisis-replay.helpers";

export interface CrisisKpiRowProps {
  readonly crisisReplay?: StressTestCrisisReplayResultDto | undefined;
  readonly runway?: StressTestRunwayDto | undefined;
  readonly isLoading?: boolean;
}

function getSignedTone(value: number): KpiCardTone {
  if (value < 0) {
    return "negative";
  }
  if (value > 0) {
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

export function CrisisKpiRow({
  crisisReplay,
  runway,
  isLoading = false,
}: CrisisKpiRowProps) {
  if (isLoading || crisisReplay === undefined || runway === undefined) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard title="Caída estimada de tu cartera" value="" isLoading />
        <KpiCard title="Vs. MSCI World (EUR)" value="" isLoading />
        <KpiCard title="Vs. Cartera 60/40 (EUR)" value="" isLoading />
        <KpiCard title="Colchón vs. recuperación" value="" isLoading />
      </div>
    );
  }

  const { activeEpisode } = crisisReplay;
  const coverageBps = runway.recoveryCoverageBps;
  const coverageLabel =
    coverageBps !== null
      ? formatBpsToPercent(coverageBps, { decimals: 0 })
      : null;

  const runwaySubtitle =
    coverageLabel !== null
      ? `Tu cubo de seguridad cubre ${coverageLabel} del tiempo de recuperación · Gasto ref. ${formatCentsToEur(runway.effectiveMonthlyExpenseCents)}/mes`
      : `Sin gasto mensual de referencia · Cubo Seguridad: ${formatCentsToEur(runway.safetyBucketCents)}`;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        title="Caída estimada de tu cartera"
        value={formatCentsToEur(crisisReplay.estimatedImpactCents, {
          showSign: crisisReplay.estimatedImpactCents !== 0,
        })}
        tone={getSignedTone(crisisReplay.estimatedImpactCents)}
        badge={
          <PercentBadge
            variant={getDrawdownBadgeVariant(crisisReplay.estimatedDrawdownBps)}
          >
            {formatBpsToPercent(crisisReplay.estimatedDrawdownBps, {
              decimals: 1,
              showSign: crisisReplay.estimatedDrawdownBps !== 0,
            })}
          </PercentBadge>
        }
        subtitle={`Patrimonio en el valle: ${formatCentsToEur(crisisReplay.postStressPortfolioCents)}`}
      />

      <KpiCard
        title="Vs. MSCI World (EUR)"
        value={formatDeltaPp(crisisReplay.deltaVsMsciWorldBps)}
        tone={getSignedTone(crisisReplay.deltaVsMsciWorldBps)}
        subtitle={`MSCI World EUR cayó ${formatBpsToPercent(activeEpisode.msciWorldDrawdownBps, { decimals: 1 })}`}
      />

      <KpiCard
        title="Vs. Cartera 60/40 (EUR)"
        value={formatDeltaPp(crisisReplay.deltaVsBalanced6040Bps)}
        tone={getSignedTone(crisisReplay.deltaVsBalanced6040Bps)}
        subtitle={`Referencia 60/40 EUR cayó ${formatBpsToPercent(activeEpisode.balanced6040DrawdownBps, { decimals: 1 })}`}
      />

      <KpiCard
        title="Colchón vs. recuperación"
        value={formatRunwayVsRecovery(
          runway.runwayMonthsTenths,
          activeEpisode.recoveryMonths,
        )}
        badge={
          coverageLabel !== null ? (
            <Badge
              variant={
                coverageBps !== null && coverageBps >= 10000
                  ? "positive"
                  : "warning"
              }
            >
              {coverageLabel}
            </Badge>
          ) : undefined
        }
        subtitle={runwaySubtitle}
      />
    </div>
  );
}
