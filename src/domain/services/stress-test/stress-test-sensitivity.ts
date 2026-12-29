import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { BenchmarkRegressionCalculator } from "@/domain/services/quantitative/BenchmarkRegressionCalculator";
import {
  MonthlyReturnSeriesResolver,
  type ResolvedMonthlySeries,
} from "@/domain/services/quantitative/MonthlyReturnSeriesResolver";
import type {
  StressTestDegradationReason,
  StressTestResolvedSource,
} from "@/shared/contracts/enums.contract";
import {
  STRESS_MIN_COMMON_MONTHS,
  STRESS_MIN_DOWN_MONTHS,
  STRESS_MIN_RSQUARED_BPS,
  type StressTestBenchmarkSeriesSource,
  type StressTestSensitivityResultDto,
  type StressTestVehicleDiagnosticsDto,
} from "@/shared/contracts/stress-test.contract";
import {
  aggregateScenarioImpacts,
  type AnalyzedAccountPosition,
  type AnalyzedVehicleContext,
  type EvaluatedVehicleShockInput,
} from "./stress-test-aggregation";
import { computeEffectiveShockBps } from "./stress-test-math";
import {
  STRESS_TEST_PROXIES_BY_KEY,
  getSystemMsciWorldEurMonthlySeries,
} from "./stress-test-presets";

export {
  STRESS_MIN_COMMON_MONTHS,
  STRESS_MIN_DOWN_MONTHS,
  STRESS_MIN_RSQUARED_BPS,
};
const STRESS_RISK_FREE_RATE_BPS = 0;

export interface ResolvedBenchmarkSeriesResult {
  readonly series: ResolvedMonthlySeries;
  readonly source: StressTestBenchmarkSeriesSource;
}

export function resolveBenchmarkSeries(
  analysisInstruments: readonly AnalysisInstrument[],
  seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>,
): ResolvedBenchmarkSeriesResult {
  const msciInstrument = analysisInstruments.find(
    (instrument) => instrument.benchmarkKey === MSCI_WORLD_BENCHMARK_KEY,
  );
  if (msciInstrument !== undefined) {
    const userSeries = seriesByInstrument.get(msciInstrument.id);
    if (
      userSeries !== undefined &&
      userSeries.monthsCount >= STRESS_MIN_COMMON_MONTHS
    ) {
      return {
        series: userSeries,
        source: "user_monthly_series",
      };
    }
  }

  return {
    series: getSystemMsciWorldEurMonthlySeries(),
    source: "system_reference_series",
  };
}

export interface ComputeVehicleDiagnosticsParams {
  readonly linkedInstrumentId: string | null;
  readonly seriesByInstrument: ReadonlyMap<string, ResolvedMonthlySeries>;
  readonly benchmarkSeries: ResolvedMonthlySeries;
}

export function computeVehicleDiagnostics(
  params: ComputeVehicleDiagnosticsParams,
): StressTestVehicleDiagnosticsDto {
  const { linkedInstrumentId, seriesByInstrument, benchmarkSeries } = params;
  if (linkedInstrumentId === null) {
    return {
      linkedAnalysisInstrumentId: null,
      commonMonthsCount: 0,
      downMonthsCount: 0,
      rSquaredBps: null,
      downsideCaptureBps: null,
      beta: null,
    };
  }

  const instrumentSeries = MonthlyReturnSeriesResolver.getOrEmpty(
    seriesByInstrument,
    linkedInstrumentId,
  );
  const regression = BenchmarkRegressionCalculator.calculate({
    instrumentSeries,
    benchmarkSeries,
    riskFreeRateBps: STRESS_RISK_FREE_RATE_BPS,
  });

  return {
    linkedAnalysisInstrumentId: linkedInstrumentId,
    commonMonthsCount: regression.commonMonthsCount,
    downMonthsCount: regression.downMonthsCount,
    rSquaredBps: regression.rSquaredBps,
    downsideCaptureBps: regression.downsideCaptureBps,
    beta: regression.beta,
  };
}

interface SensitivityResolution {
  readonly resolvedSource: StressTestResolvedSource;
  readonly degradationReason: StressTestDegradationReason | null;
  readonly effectiveSensitivityBps: number;
}

function resolveAutoSensitivity(
  context: AnalyzedVehicleContext,
  proxyDefaultSensitivityBps: number,
): SensitivityResolution {
  const { diagnostics } = context;

  if (diagnostics.linkedAnalysisInstrumentId === null) {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "no_analysis_instrument",
      effectiveSensitivityBps: proxyDefaultSensitivityBps,
    };
  }

  if (
    diagnostics.commonMonthsCount < STRESS_MIN_COMMON_MONTHS ||
    diagnostics.downMonthsCount < STRESS_MIN_DOWN_MONTHS
  ) {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "insufficient_sample",
      effectiveSensitivityBps: proxyDefaultSensitivityBps,
    };
  }

  if (
    diagnostics.rSquaredBps === null ||
    diagnostics.rSquaredBps < STRESS_MIN_RSQUARED_BPS
  ) {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "low_r_squared",
      effectiveSensitivityBps: proxyDefaultSensitivityBps,
    };
  }

  if (diagnostics.downsideCaptureBps === null) {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "missing_capture_ratio",
      effectiveSensitivityBps: proxyDefaultSensitivityBps,
    };
  }

  return {
    resolvedSource: "real_data",
    degradationReason: null,
    effectiveSensitivityBps: diagnostics.downsideCaptureBps,
  };
}

function resolveVehicleSensitivity(
  context: AnalyzedVehicleContext,
): SensitivityResolution {
  const proxyDefaultSensitivityBps =
    STRESS_TEST_PROXIES_BY_KEY[context.effectiveProxyKey]
      .defaultDownsideCaptureBps;

  if (
    context.assumptionMode === "manual" &&
    context.assumption?.manualSensitivityBps !== null &&
    context.assumption?.manualSensitivityBps !== undefined
  ) {
    return {
      resolvedSource: "manual_override",
      degradationReason: null,
      effectiveSensitivityBps: context.assumption.manualSensitivityBps,
    };
  }

  if (context.assumptionMode === "proxy") {
    return {
      resolvedSource: "category_proxy",
      degradationReason: "forced_proxy",
      effectiveSensitivityBps: proxyDefaultSensitivityBps,
    };
  }

  return resolveAutoSensitivity(context, proxyDefaultSensitivityBps);
}

export interface EvaluateSensitivityScenarioParams {
  readonly shockBps: number;
  readonly vehicles: readonly AnalyzedVehicleContext[];
  readonly positiveAccounts: readonly AnalyzedAccountPosition[];
}

export function evaluateSensitivityScenario(
  params: EvaluateSensitivityScenarioParams,
): StressTestSensitivityResultDto {
  const { shockBps, vehicles, positiveAccounts } = params;

  const evaluatedVehicles: EvaluatedVehicleShockInput[] = vehicles.map(
    (context) => {
      const resolution = resolveVehicleSensitivity(context);
      return {
        context,
        resolvedSource: resolution.resolvedSource,
        degradationReason: resolution.degradationReason,
        effectiveSensitivityBps: resolution.effectiveSensitivityBps,
        estimatedShockBps: computeEffectiveShockBps(
          shockBps,
          resolution.effectiveSensitivityBps,
        ),
      };
    },
  );

  const aggregated = aggregateScenarioImpacts({
    evaluatedVehicles,
    positiveAccounts,
  });

  return {
    shockBps,
    analyzedPortfolioCents: aggregated.analyzedPortfolioCents,
    estimatedImpactCents: aggregated.estimatedImpactCents,
    estimatedDrawdownBps: aggregated.estimatedDrawdownBps,
    postStressPortfolioCents: aggregated.postStressPortfolioCents,
    topTwoLossShareBps: aggregated.topTwoLossShareBps,
    cashAccountsTotalCents: aggregated.cashAccountsTotalCents,
    sourceBreakdown: aggregated.sourceBreakdown,
    buckets: aggregated.buckets,
    vehicles: aggregated.vehicles,
  };
}
