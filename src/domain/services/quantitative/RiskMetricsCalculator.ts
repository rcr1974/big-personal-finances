import {
  MIN_ANALYTICS_MONTHS,
  type DrawdownSummaryDto,
  type RiskMetricsDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";
import {
  BPS_SCALE,
  ZERO_VARIANCE_EPSILON,
  bpsToRatio,
  computeAnnualizedCagrBps,
  monthlyRiskFreeRate,
  normalizeZero,
  roundTo2,
} from "./quantitative-math";

export interface CalculateRiskMetricsParams {
  readonly series: ResolvedMonthlySeries;
  readonly drawdown: DrawdownSummaryDto;
  readonly riskFreeRateBps: number;
}

const SQRT_12 = Math.sqrt(12);

function computeSampleStdDev(values: readonly number[], mean: number): number {
  if (values.length < 2) {
    return 0;
  }

  let sumSq = 0;
  for (const val of values) {
    const diff = val - mean;
    sumSq += diff * diff;
  }

  const variance = sumSq / (values.length - 1);
  return variance <= ZERO_VARIANCE_EPSILON ? 0 : Math.sqrt(variance);
}

function computeDownsideDeviation(
  returns: readonly number[],
  monthlyRf: number,
): number {
  if (returns.length === 0) {
    return 0;
  }

  let sumDownsideSq = 0;
  for (const r of returns) {
    const excess = r - monthlyRf;
    if (excess < 0) {
      sumDownsideSq += excess * excess;
    }
  }

  const variance = sumDownsideSq / returns.length;
  return variance <= ZERO_VARIANCE_EPSILON ? 0 : Math.sqrt(variance);
}

function computeCalmarRatio(
  cagrBps: number | null,
  maxDrawdownBps: number | null,
): number | null {
  if (cagrBps === null || maxDrawdownBps === null || maxDrawdownBps >= 0) {
    return null;
  }
  return roundTo2(cagrBps / Math.abs(maxDrawdownBps));
}

function calculate(params: CalculateRiskMetricsParams): RiskMetricsDto {
  const { series, drawdown, riskFreeRateBps } = params;
  const count = series.monthsCount;

  if (count < MIN_ANALYTICS_MONTHS) {
    return {
      monthsCount: count,
      hasSufficientMonthlyData: false,
      hasMonthlyGaps: series.hasMonthlyGaps,
      cagrBps: null,
      volatilityBps: null,
      sharpeRatio: null,
      sortinoRatio: null,
      calmarRatio: null,
      drawdown,
    };
  }

  const returnsBps = series.points.map((point) => point.returnBps);
  const returns = returnsBps.map(bpsToRatio);
  const meanReturn = returns.reduce((acc, r) => acc + r, 0) / count;
  const monthlyRf = monthlyRiskFreeRate(riskFreeRateBps);
  const meanExcess = meanReturn - monthlyRf;

  const sampleStd = computeSampleStdDev(returns, meanReturn);
  const downsideDev = computeDownsideDeviation(returns, monthlyRf);

  const cagrBps = computeAnnualizedCagrBps(returnsBps);
  const volatilityBps = normalizeZero(
    Math.round(sampleStd * SQRT_12 * BPS_SCALE),
  );
  const sharpeRatio =
    sampleStd > 0 ? roundTo2((meanExcess / sampleStd) * SQRT_12) : null;
  const sortinoRatio =
    downsideDev > 0 ? roundTo2((meanExcess / downsideDev) * SQRT_12) : null;
  const calmarRatio = computeCalmarRatio(cagrBps, drawdown.maxDrawdownBps);

  return {
    monthsCount: count,
    hasSufficientMonthlyData: true,
    hasMonthlyGaps: series.hasMonthlyGaps,
    cagrBps,
    volatilityBps,
    sharpeRatio,
    sortinoRatio,
    calmarRatio,
    drawdown,
  };
}

export const RiskMetricsCalculator = {
  calculate,
} as const;
