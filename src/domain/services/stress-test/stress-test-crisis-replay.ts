import {
  MonthlyReturnSeriesResolver,
  type ResolvedMonthlySeries,
} from "@/domain/services/quantitative/MonthlyReturnSeriesResolver";
import { computeCompoundReturnBps } from "@/domain/services/quantitative/quantitative-math";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  StressTestDegradationReason,
  StressTestResolvedSource,
} from "@/shared/contracts/enums.contract";
import type {
  StressTestCrisisReplayResultDto,
  StressTestEpisodeDto,
  StressTestEpisodeSummaryRowDto,
} from "@/shared/contracts/stress-test.contract";
import {
  aggregateScenarioImpacts,
  type AnalyzedAccountPosition,
  type AnalyzedVehicleContext,
  type EvaluatedVehicleShockInput,
} from "./stress-test-aggregation";
import { normalizeZero } from "./stress-test-math";

export function buildCrisisWindowMonths(
  peakMonth: string,
  troughMonth: string,
): string[] {
  const peak = YearMonth.parse(peakMonth);
  const trough = YearMonth.parse(troughMonth);
  const start = peak.equals(trough) ? peak : peak.next();
  return start.rangeTo(trough).map((ym) => ym.toString());
}

interface CrisisShockResolution {
  readonly resolvedSource: StressTestResolvedSource;
  readonly degradationReason: StressTestDegradationReason | null;
  readonly estimatedShockBps: number;
}

function resolveAutoCrisisShock(params: {
  readonly context: AnalyzedVehicleContext;
  readonly proxyShockBps: number;
  readonly windowMonths: readonly string[];
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
}): CrisisShockResolution {
  const { context, proxyShockBps, windowMonths, seriesByInstrument } = params;
  const linkedId = context.diagnostics.linkedAnalysisInstrumentId;

  if (linkedId === null) {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "no_analysis_instrument",
      estimatedShockBps: proxyShockBps,
    };
  }

  const series = MonthlyReturnSeriesResolver.getOrEmpty(
    seriesByInstrument,
    linkedId,
  );
  const returnsBps: number[] = [];

  for (const yearMonth of windowMonths) {
    const monthlyReturnBps = series.byYearMonth.get(yearMonth);
    if (monthlyReturnBps === undefined) {
      return {
        resolvedSource: "category_proxy",
        degradationReason: "incomplete_crisis_window",
        estimatedShockBps: proxyShockBps,
      };
    }
    returnsBps.push(monthlyReturnBps);
  }

  const compoundedBps = computeCompoundReturnBps(returnsBps);
  if (compoundedBps === null) {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "incomplete_crisis_window",
      estimatedShockBps: proxyShockBps,
    };
  }

  return {
    resolvedSource: "real_data",
    degradationReason: null,
    estimatedShockBps: compoundedBps,
  };
}

function resolveVehicleCrisisShock(params: {
  readonly context: AnalyzedVehicleContext;
  readonly episode: StressTestEpisodeDto;
  readonly windowMonths: readonly string[];
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
}): CrisisShockResolution {
  const { context, episode, windowMonths, seriesByInstrument } = params;
  const proxyShockBps = episode.proxyDrawdownsBps[context.effectiveProxyKey];

  if (
    context.assumptionMode === "manual" &&
    context.assumption?.manualCrisisShockBps !== null &&
    context.assumption?.manualCrisisShockBps !== undefined
  ) {
    return {
      resolvedSource: "manual_override",
      degradationReason: null,
      estimatedShockBps: context.assumption.manualCrisisShockBps,
    };
  }

  if (context.assumptionMode === "proxy") {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "forced_proxy",
      estimatedShockBps: proxyShockBps,
    };
  }

  return resolveAutoCrisisShock({
    context,
    proxyShockBps,
    windowMonths,
    seriesByInstrument,
  });
}

function evaluateSingleEpisode(params: {
  readonly episode: StressTestEpisodeDto;
  readonly vehicles: readonly AnalyzedVehicleContext[];
  readonly positiveAccounts: readonly AnalyzedAccountPosition[];
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
}) {
  const { episode, vehicles, positiveAccounts, seriesByInstrument } = params;
  const windowMonths = buildCrisisWindowMonths(
    episode.peakMonth,
    episode.troughMonth,
  );

  const evaluatedVehicles: EvaluatedVehicleShockInput[] = vehicles.map(
    (context) => {
      const resolution = resolveVehicleCrisisShock({
        context,
        episode,
        windowMonths,
        seriesByInstrument,
      });
      return {
        context,
        resolvedSource: resolution.resolvedSource,
        degradationReason: resolution.degradationReason,
        effectiveSensitivityBps: null,
        estimatedShockBps: resolution.estimatedShockBps,
      };
    },
  );

  const aggregated = aggregateScenarioImpacts({
    evaluatedVehicles,
    positiveAccounts,
  });

  const deltaVsMsciWorldBps = normalizeZero(
    aggregated.estimatedDrawdownBps - episode.msciWorldDrawdownBps,
  );
  const deltaVsBalanced6040Bps = normalizeZero(
    aggregated.estimatedDrawdownBps - episode.balanced6040DrawdownBps,
  );

  return {
    aggregated,
    deltaVsMsciWorldBps,
    deltaVsBalanced6040Bps,
  };
}

export interface EvaluateCrisisReplayParams {
  readonly activeEpisode: StressTestEpisodeDto;
  readonly allEpisodes: readonly StressTestEpisodeDto[];
  readonly vehicles: readonly AnalyzedVehicleContext[];
  readonly positiveAccounts: readonly AnalyzedAccountPosition[];
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
}

export function evaluateCrisisReplay(
  params: EvaluateCrisisReplayParams,
): StressTestCrisisReplayResultDto {
  const {
    activeEpisode,
    allEpisodes,
    vehicles,
    positiveAccounts,
    seriesByInstrument,
  } = params;

  let activeResult: ReturnType<typeof evaluateSingleEpisode> | null = null;
  const episodeSummaries: StressTestEpisodeSummaryRowDto[] = [];

  for (const episode of allEpisodes) {
    const evaluated = evaluateSingleEpisode({
      episode,
      vehicles,
      positiveAccounts,
      seriesByInstrument,
    });

    if (episode.id === activeEpisode.id) {
      activeResult = evaluated;
    }

    episodeSummaries.push({
      episodeId: episode.id,
      name: episode.name,
      isSystem: episode.isSystem,
      peakMonth: episode.peakMonth,
      troughMonth: episode.troughMonth,
      recoveryMonths: episode.recoveryMonths,
      portfolioDrawdownBps: evaluated.aggregated.estimatedDrawdownBps,
      portfolioImpactCents: evaluated.aggregated.estimatedImpactCents,
      msciWorldDrawdownBps: episode.msciWorldDrawdownBps,
      balanced6040DrawdownBps: episode.balanced6040DrawdownBps,
      deltaVsMsciWorldBps: evaluated.deltaVsMsciWorldBps,
      deltaVsBalanced6040Bps: evaluated.deltaVsBalanced6040Bps,
    });
  }

  const finalActive =
    activeResult ??
    evaluateSingleEpisode({
      episode: activeEpisode,
      vehicles,
      positiveAccounts,
      seriesByInstrument,
    });

  return {
    activeEpisode,
    analyzedPortfolioCents: finalActive.aggregated.analyzedPortfolioCents,
    estimatedImpactCents: finalActive.aggregated.estimatedImpactCents,
    estimatedDrawdownBps: finalActive.aggregated.estimatedDrawdownBps,
    postStressPortfolioCents: finalActive.aggregated.postStressPortfolioCents,
    deltaVsMsciWorldBps: finalActive.deltaVsMsciWorldBps,
    deltaVsBalanced6040Bps: finalActive.deltaVsBalanced6040Bps,
    cashAccountsTotalCents: finalActive.aggregated.cashAccountsTotalCents,
    sourceBreakdown: finalActive.aggregated.sourceBreakdown,
    buckets: finalActive.aggregated.buckets,
    vehicles: finalActive.aggregated.vehicles,
    episodeSummaries,
  };
}
