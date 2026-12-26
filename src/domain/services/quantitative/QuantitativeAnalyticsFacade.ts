import {
  sortInstrumentDtos,
  type MonthlyReturnLike,
} from "@/domain/services/instrument-analytics/rule-2b";
import {
  MIN_ANALYTICS_MONTHS,
  type InstrumentQuantitativeRowDto,
  type QuantitativeComparisonAnalyticsResponseDto,
  type QuantitativeDetailAnalyticsResponseDto,
  type QuantitativeInstrumentRefDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import { BenchmarkRegressionCalculator } from "./BenchmarkRegressionCalculator";
import { CorrelationMatrixCalculator } from "./CorrelationMatrixCalculator";
import { DrawdownCalculator, type DrawdownAnalysis } from "./DrawdownCalculator";
import { MarketRegimeDetector } from "./MarketRegimeDetector";
import {
  MonthlyReturnSeriesResolver,
  type ResolvedMonthlySeries,
} from "./MonthlyReturnSeriesResolver";
import { RiskMetricsCalculator } from "./RiskMetricsCalculator";
import { RollingReturnsCalculator } from "./RollingReturnsCalculator";

interface BaseAnalyticsParams {
  readonly monthlyReturns: readonly MonthlyReturnLike[];
  readonly benchmarkId?: string | undefined;
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly riskFreeRateBps: number;
}

export interface BuildComparisonAnalyticsParams extends BaseAnalyticsParams {
  readonly instruments: readonly QuantitativeInstrumentRefDto[];
  readonly benchmarkOptions?:
    | readonly QuantitativeInstrumentRefDto[]
    | undefined;
}

export interface BuildDetailAnalyticsParams extends BaseAnalyticsParams {
  readonly instrument: QuantitativeInstrumentRefDto;
  readonly benchmarkOptions: readonly QuantitativeInstrumentRefDto[];
  readonly preferredBenchmarkId?: string | null | undefined;
}

function selectBenchmarkRef(
  sortedOptions: readonly QuantitativeInstrumentRefDto[],
  seriesMap: ReadonlyMap<string, ResolvedMonthlySeries>,
  benchmarkId?: string,
  preferredBenchmarkId?: string | null,
): QuantitativeInstrumentRefDto | null {
  const explicit =
    benchmarkId !== undefined
      ? sortedOptions.find((opt) => opt.id === benchmarkId)
      : undefined;
  if (explicit !== undefined) return explicit;

  const defaultBench = sortedOptions.find((opt) => opt.isBenchmark) ?? null;
  if (preferredBenchmarkId !== undefined && preferredBenchmarkId !== null) {
    const preferred = sortedOptions.find((opt) => opt.id === preferredBenchmarkId);
    const count = preferred ? (seriesMap.get(preferred.id)?.monthsCount ?? 0) : 0;
    if (preferred !== undefined && (count >= MIN_ANALYTICS_MONTHS || defaultBench === null)) {
      return preferred;
    }
  }
  return defaultBench;
}

function resolveSharedEnvelope(params: {
  readonly sortedOptions: readonly QuantitativeInstrumentRefDto[];
  readonly seriesMap: ReadonlyMap<string, ResolvedMonthlySeries>;
  readonly targetSeries: readonly ResolvedMonthlySeries[];
  readonly riskFreeRateBps: number;
  readonly benchmarkId?: string | undefined;
  readonly preferredBenchmarkId?: string | null | undefined;
}) {
  const { sortedOptions, seriesMap, targetSeries, riskFreeRateBps } = params;
  const benchmarkRef = selectBenchmarkRef(
    sortedOptions,
    seriesMap,
    params.benchmarkId,
    params.preferredBenchmarkId,
  );
  const benchSeries = benchmarkRef
    ? MonthlyReturnSeriesResolver.getOrEmpty(seriesMap, benchmarkRef.id)
    : null;
  const benchmarkHasMonthlyData = (benchSeries?.monthsCount ?? 0) >= MIN_ANALYTICS_MONTHS;
  const benchmarkDrawdown = benchSeries ? DrawdownCalculator.analyze(benchSeries) : null;
  const regimes =
    benchmarkHasMonthlyData && benchmarkDrawdown !== null
      ? MarketRegimeDetector.detect({
          benchmarkTrajectory: benchmarkDrawdown.trajectory,
          instrumentSeriesList: targetSeries,
        })
      : { regimeBands: [], crisisEpisodes: [] };
  const monthsTimeline = MonthlyReturnSeriesResolver.buildMonthsTimeline(
    benchSeries ? [...targetSeries, benchSeries] : targetSeries,
  );

  return {
    activeBenchmarkSeries: benchmarkHasMonthlyData ? benchSeries : null,
    benchmarkDrawdown,
    envelope: {
      benchmarkInstrumentId: benchmarkRef?.id ?? null,
      benchmarkName: benchmarkRef?.name ?? null,
      benchmarkHasMonthlyData,
      benchmarkOptions: [...sortedOptions],
      riskFreeRateBps,
      fromMonth: monthsTimeline[0] ?? null,
      toMonth: monthsTimeline[monthsTimeline.length - 1] ?? null,
      monthsTimeline,
      ...regimes,
    },
  };
}

function buildRow(params: {
  readonly instrument: QuantitativeInstrumentRefDto;
  readonly series: ResolvedMonthlySeries;
  readonly drawdown: DrawdownAnalysis;
  readonly activeBenchmarkSeries: ResolvedMonthlySeries | null;
  readonly riskFreeRateBps: number;
}): InstrumentQuantitativeRowDto {
  const { instrument, series, drawdown, activeBenchmarkSeries, riskFreeRateBps } = params;
  return {
    instrument,
    risk: RiskMetricsCalculator.calculate({ series, drawdown: drawdown.summary, riskFreeRateBps }),
    benchmark: BenchmarkRegressionCalculator.calculate({
      instrumentSeries: series,
      benchmarkSeries: activeBenchmarkSeries,
      riskFreeRateBps,
    }),
    monthlySeries: drawdown.monthlySeries,
    rolling3y: RollingReturnsCalculator.calculate({ series, windowMonths: 36 }),
    rolling5y: RollingReturnsCalculator.calculate({ series, windowMonths: 60 }),
  };
}

function buildComparisonAnalytics(
  params: BuildComparisonAnalyticsParams,
): QuantitativeComparisonAnalyticsResponseDto {
  const sorted = sortInstrumentDtos(params.instruments);
  const sortedOptions =
    params.benchmarkOptions !== undefined
      ? sortInstrumentDtos(params.benchmarkOptions)
      : sorted;
  const instrumentIds = sorted.map((inst) => inst.id);
  const resolveIds = [
    ...new Set([...instrumentIds, ...sortedOptions.map((opt) => opt.id)]),
  ];
  const seriesMap = MonthlyReturnSeriesResolver.resolveMany({
    instrumentIds: resolveIds,
    monthlyReturns: params.monthlyReturns,
    fromYear: params.fromYear,
    toYear: params.toYear,
  });
  const orderedSeries = sorted.map((i) => MonthlyReturnSeriesResolver.getOrEmpty(seriesMap, i.id));
  const { activeBenchmarkSeries, envelope } = resolveSharedEnvelope({
    sortedOptions,
    seriesMap,
    targetSeries: orderedSeries,
    riskFreeRateBps: params.riskFreeRateBps,
    benchmarkId: params.benchmarkId,
  });
  const rows = sorted.map((inst, idx) => {
    const series = orderedSeries[idx] ?? MonthlyReturnSeriesResolver.emptySeries(inst.id);
    return buildRow({
      instrument: inst,
      series,
      drawdown: DrawdownCalculator.analyze(series),
      activeBenchmarkSeries,
      riskFreeRateBps: params.riskFreeRateBps,
    });
  });

  return {
    ...envelope,
    rows,
    correlationMatrix: CorrelationMatrixCalculator.calculate({
      instrumentIds,
      seriesByInstrumentId: seriesMap,
    }),
  };
}

function buildDetailAnalytics(
  params: BuildDetailAnalyticsParams,
): QuantitativeDetailAnalyticsResponseDto {
  const sortedOptions = sortInstrumentDtos(params.benchmarkOptions);
  const seriesMap = MonthlyReturnSeriesResolver.resolveMany({
    instrumentIds: [...new Set([params.instrument.id, ...sortedOptions.map((o) => o.id)])],
    monthlyReturns: params.monthlyReturns,
    fromYear: params.fromYear,
    toYear: params.toYear,
  });
  const instSeries = MonthlyReturnSeriesResolver.getOrEmpty(seriesMap, params.instrument.id);
  const { activeBenchmarkSeries, benchmarkDrawdown, envelope } = resolveSharedEnvelope({
    sortedOptions,
    seriesMap,
    targetSeries: [instSeries],
    riskFreeRateBps: params.riskFreeRateBps,
    benchmarkId: params.benchmarkId,
    preferredBenchmarkId: params.preferredBenchmarkId,
  });
  const instDrawdown = DrawdownCalculator.analyze(instSeries);
  const row = buildRow({
    instrument: params.instrument,
    series: instSeries,
    drawdown: instDrawdown,
    activeBenchmarkSeries,
    riskFreeRateBps: params.riskFreeRateBps,
  });

  return {
    instrument: params.instrument,
    ...envelope,
    risk: row.risk,
    benchmark: row.benchmark,
    instrumentSeries: instDrawdown.monthlySeries,
    benchmarkSeries: benchmarkDrawdown?.monthlySeries ?? [],
    rolling3y: row.rolling3y,
    rolling5y: row.rolling5y,
  };
}

export const QuantitativeAnalyticsFacade = {
  buildComparisonAnalytics,
  buildDetailAnalytics,
} as const;
