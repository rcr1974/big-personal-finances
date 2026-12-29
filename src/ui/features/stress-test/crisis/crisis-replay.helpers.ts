import type {
  StressTestBucketImpactDto,
  StressTestCrisisReplayResultDto,
  StressTestSourceBreakdownDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  formatYearMonthShort,
} from "@/shared/formatters";
import {
  type StressBucketFilter,
  formatTenthsSpanish,
  getStressBucketFullLabel,
  sortBucketsCanonical,
} from "@/ui/features/stress-test/stress-test.helpers";

export type CrisisBarTone = "brand" | "neutral" | "positive" | "warning" | "negative" | "action";

export interface CrisisComparisonBarDatum {
  readonly key: string;
  readonly label: string;
  readonly badgeText?: string | undefined;
  readonly drawdownBps: number;
  readonly absDrawdownBps: number;
  readonly valueLabel: string;
  readonly tone: CrisisBarTone;
  readonly tooltipSubtitle?: string | undefined;
  readonly tooltipItems: readonly {
    readonly label: string;
    readonly value: string;
    readonly valueClassName?: string | undefined;
  }[];
}

export function formatEpisodeWindow(
  peakMonth: string,
  troughMonth: string,
  separator = " → ",
): string {
  return `${formatYearMonthShort(peakMonth)}${separator}${formatYearMonthShort(troughMonth)}`;
}

export function formatDeltaPp(deltaBps: number): string {
  if (deltaBps === 0) {
    return "En línea (0,0 pp)";
  }
  const formatted = formatBpsToPercent(deltaBps, {
    decimals: 1,
    showSign: true,
  }).replace(/%$/, "");
  return deltaBps > 0 ? `${formatted} pp mejor` : `${formatted} pp peor`;
}

export function formatRunwayVsRecovery(
  runwayMonthsTenths: number | null,
  recoveryMonths: number,
): string {
  const runwayLabel =
    runwayMonthsTenths === null
      ? "N/D"
      : `${formatTenthsSpanish(runwayMonthsTenths)} m`;
  return `${runwayLabel} / ${recoveryMonths} m`;
}

export function formatSourceBreakdownSummary(
  breakdown: StressTestSourceBreakdownDto,
): string {
  const realLabel = breakdown.realDataCount === 1 ? "1 real" : `${breakdown.realDataCount} reales`;
  return `${realLabel} · ${breakdown.categoryProxyCount} proxy · ${breakdown.manualOverrideCount} manual`;
}

function getBucketBarTone(bucket: StressTestBucketImpactDto): CrisisBarTone {
  if (bucket.estimatedShockBps >= 0) {
    return "positive";
  }
  if (bucket.bucketKey === "defensive_income") {
    return "warning";
  }
  if (bucket.bucketKey === "alternatives_illiquid") {
    return "action";
  }
  return "negative";
}

function buildBenchmarkReferenceBar(params: {
  readonly key: string;
  readonly label: string;
  readonly drawdownBps: number;
  readonly deltaBps: number;
  readonly tooltipSubtitle: string;
}): CrisisComparisonBarDatum {
  const formatted = formatBpsToPercent(params.drawdownBps, { decimals: 1 });
  return {
    key: params.key,
    label: params.label,
    drawdownBps: params.drawdownBps,
    absDrawdownBps: Math.abs(params.drawdownBps),
    valueLabel: formatted,
    tone: "neutral",
    tooltipSubtitle: params.tooltipSubtitle,
    tooltipItems: [
      { label: "Caída en el episodio", value: formatted },
      { label: "Diferencial de tu cartera", value: formatDeltaPp(params.deltaBps) },
    ],
  };
}

export function buildCrisisReferencesChartData(
  crisisReplay: StressTestCrisisReplayResultDto,
): CrisisComparisonBarDatum[] {
  const { activeEpisode } = crisisReplay;
  const portfolioDrawdownLabel = formatBpsToPercent(
    crisisReplay.estimatedDrawdownBps,
    {
      decimals: 1,
      showSign: crisisReplay.estimatedDrawdownBps > 0,
    },
  );
  return [
    {
      key: "portfolio",
      label: "Mi cartera",
      drawdownBps: crisisReplay.estimatedDrawdownBps,
      absDrawdownBps: Math.abs(crisisReplay.estimatedDrawdownBps),
      valueLabel: portfolioDrawdownLabel,
      tone: "brand",
      tooltipSubtitle: activeEpisode.name,
      tooltipItems: [
        {
          label: "Caída estimada",
          value: portfolioDrawdownLabel,
          valueClassName:
            crisisReplay.estimatedDrawdownBps < 0
              ? "text-negative"
              : "text-positive-text",
        },
        {
          label: "Impacto estimado",
          value: formatCentsToEur(crisisReplay.estimatedImpactCents, {
            showSign: crisisReplay.estimatedImpactCents > 0,
          }),
        },
        {
          label: "Patrimonio en el valle",
          value: formatCentsToEur(crisisReplay.postStressPortfolioCents),
        },
      ],
    },
    buildBenchmarkReferenceBar({
      key: "msci_world_eur",
      label: "MSCI World EUR",
      drawdownBps: activeEpisode.msciWorldDrawdownBps,
      deltaBps: crisisReplay.deltaVsMsciWorldBps,
      tooltipSubtitle: "Índice de referencia global en EUR",
    }),
    buildBenchmarkReferenceBar({
      key: "balanced_6040_eur",
      label: "60/40 global EUR",
      drawdownBps: activeEpisode.balanced6040DrawdownBps,
      deltaBps: crisisReplay.deltaVsBalanced6040Bps,
      tooltipSubtitle: "Referencia equilibrada 60/40 en EUR",
    }),
  ];
}

export function buildCrisisBucketsChartData(
  buckets: readonly StressTestBucketImpactDto[],
): CrisisComparisonBarDatum[] {
  const ordered = sortBucketsCanonical(buckets);

  return ordered.map((bucket) => {
    const shockLabel = formatBpsToPercent(bucket.estimatedShockBps, {
      decimals: 1,
      showSign: bucket.estimatedShockBps > 0,
    });
    const isDefensiveRateHit =
      bucket.bucketKey === "defensive_income" && bucket.estimatedShockBps <= -1000;
    return {
      key: bucket.bucketKey ?? "unassigned",
      label: getStressBucketFullLabel(bucket.bucketKey),
      badgeText: isDefensiveRateHit ? "Impacto tipos" : undefined,
      drawdownBps: bucket.estimatedShockBps,
      absDrawdownBps: Math.abs(bucket.estimatedShockBps),
      valueLabel: shockLabel,
      tone: getBucketBarTone(bucket),
      tooltipSubtitle: `Peso actual: ${formatBpsToPercent(bucket.portfolioWeightBps, { decimals: 1 })}`,
      tooltipItems: [
        {
          label: "Valor actual",
          value: formatCentsToEur(bucket.currentValueCents),
        },
        {
          label: "Caída en el episodio",
          value: shockLabel,
          valueClassName:
            bucket.estimatedShockBps < 0 ? "text-negative" : "text-positive-text",
        },
        {
          label: "Impacto estimado",
          value: formatCentsToEur(bucket.estimatedImpactCents, {
            showSign: bucket.estimatedImpactCents > 0,
          }),
        },
        {
          label: "Valor en el valle",
          value: formatCentsToEur(bucket.postStressValueCents),
        },
      ],
    };
  });
}

export function countVehiclesByBucket(
  vehicles: readonly StressTestVehicleImpactDto[],
): Readonly<Record<StressBucketFilter, number>> {
  const counts: Record<StressBucketFilter, number> = {
    all: vehicles.length,
    safety_liquidity: 0,
    defensive_income: 0,
    liquid_growth: 0,
    alternatives_illiquid: 0,
    unassigned: 0,
  };
  for (const vehicle of vehicles) {
    const key: StressBucketFilter = vehicle.bucketKey ?? "unassigned";
    counts[key] += 1;
  }
  return counts;
}
