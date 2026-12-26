import {
  MIN_ANALYTICS_MONTHS,
  type BenchmarkMetricsDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";
import {
  BPS_SCALE,
  MAX_RETURN_BPS,
  MIN_RETURN_BPS,
  ZERO_VARIANCE_EPSILON,
  alignCommonMonths,
  monthlyRiskFreeRate,
  normalizeZero,
  roundTo2,
  type AlignedMonthPair,
} from "./quantitative-math";

export interface CalculateBenchmarkMetricsParams {
  readonly instrumentSeries: ResolvedMonthlySeries;
  readonly benchmarkSeries: ResolvedMonthlySeries | null;
  readonly riskFreeRateBps: number;
}

const CAPTURE_DENOM_EPSILON = 1e-12;

interface RegressionSummary {
  readonly beta: number | null;
  readonly alphaBps: number | null;
  readonly rSquaredBps: number | null;
}

function emptyMetrics(
  commonMonthsCount: number,
  upMonthsCount: number,
  downMonthsCount: number,
): BenchmarkMetricsDto {
  return {
    commonMonthsCount,
    beta: null,
    alphaBps: null,
    rSquaredBps: null,
    upsideCaptureBps: null,
    downsideCaptureBps: null,
    upMonthsCount,
    downMonthsCount,
  };
}

function computeRegression(
  pairs: readonly AlignedMonthPair[],
  riskFreeRateBps: number,
): RegressionSummary {
  const count = pairs.length;
  let sumI = 0;
  let sumB = 0;
  for (const pair of pairs) {
    sumI += pair.returnA;
    sumB += pair.returnB;
  }
  const meanI = sumI / count;
  const meanB = sumB / count;

  let sII = 0;
  let sBB = 0;
  let sIB = 0;
  for (const pair of pairs) {
    const diffI = pair.returnA - meanI;
    const diffB = pair.returnB - meanB;
    sII += diffI * diffI;
    sBB += diffB * diffB;
    sIB += diffI * diffB;
  }

  const varB = sBB / (count - 1);
  const varI = sII / (count - 1);
  const covIB = sIB / (count - 1);

  if (varB <= ZERO_VARIANCE_EPSILON) {
    return { beta: null, alphaBps: null, rSquaredBps: null };
  }

  const rawBeta = covIB / varB;
  const beta = roundTo2(rawBeta);

  const monthlyRf = monthlyRiskFreeRate(riskFreeRateBps);
  const alphaMonthly = meanI - monthlyRf - rawBeta * (meanB - monthlyRf);
  const alphaBps = annualizeAlphaBps(alphaMonthly);

  let rSquaredBps: number | null = null;
  if (varI > ZERO_VARIANCE_EPSILON) {
    const corr = covIB / Math.sqrt(varI * varB);
    const r2 = Math.min(1, Math.max(0, corr * corr));
    rSquaredBps = normalizeZero(Math.round(r2 * BPS_SCALE));
  }

  return { beta, alphaBps, rSquaredBps };
}

function annualizeAlphaBps(alphaMonthly: number): number | null {
  if (1 + alphaMonthly <= 0) {
    return null;
  }
  const annualAlpha = Math.pow(1 + alphaMonthly, 12) - 1;
  if (!Number.isFinite(annualAlpha)) {
    return null;
  }
  const rounded = Math.round(annualAlpha * BPS_SCALE);
  if (
    !Number.isSafeInteger(rounded) ||
    rounded < MIN_RETURN_BPS ||
    rounded > MAX_RETURN_BPS
  ) {
    return null;
  }
  return normalizeZero(rounded);
}

function computeCaptureRatioBps(
  pairs: readonly AlignedMonthPair[],
  direction: "up" | "down",
): number | null {
  const subset = pairs.filter((pair) =>
    direction === "up" ? pair.returnB > 0 : pair.returnB < 0,
  );
  const n = subset.length;
  if (n === 0) {
    return null;
  }

  let logSumI = 0;
  let logSumB = 0;
  for (const pair of subset) {
    if (pair.returnA <= -1 || pair.returnB <= -1) {
      return null;
    }
    logSumI += Math.log1p(pair.returnA);
    logSumB += Math.log1p(pair.returnB);
  }

  const annualizedI = Math.expm1((logSumI * 12) / n);
  const annualizedB = Math.expm1((logSumB * 12) / n);

  if (direction === "up" && annualizedB <= CAPTURE_DENOM_EPSILON) {
    return null;
  }
  if (direction === "down" && annualizedB >= -CAPTURE_DENOM_EPSILON) {
    return null;
  }

  const ratio = annualizedI / annualizedB;
  if (!Number.isFinite(ratio)) {
    return null;
  }

  return normalizeZero(Math.round(ratio * BPS_SCALE));
}

function calculate(
  params: CalculateBenchmarkMetricsParams,
): BenchmarkMetricsDto {
  const { instrumentSeries, benchmarkSeries, riskFreeRateBps } = params;

  if (benchmarkSeries === null) {
    return emptyMetrics(0, 0, 0);
  }

  const pairs = alignCommonMonths(instrumentSeries, benchmarkSeries);
  let upMonthsCount = 0;
  let downMonthsCount = 0;
  for (const pair of pairs) {
    if (pair.returnB > 0) {
      upMonthsCount += 1;
    } else if (pair.returnB < 0) {
      downMonthsCount += 1;
    }
  }

  if (pairs.length < MIN_ANALYTICS_MONTHS) {
    return emptyMetrics(pairs.length, upMonthsCount, downMonthsCount);
  }

  const { beta, alphaBps, rSquaredBps } = computeRegression(
    pairs,
    riskFreeRateBps,
  );
  const upsideCaptureBps = computeCaptureRatioBps(pairs, "up");
  const downsideCaptureBps = computeCaptureRatioBps(pairs, "down");

  return {
    commonMonthsCount: pairs.length,
    beta,
    alphaBps,
    rSquaredBps,
    upsideCaptureBps,
    downsideCaptureBps,
    upMonthsCount,
    downMonthsCount,
  };
}

export const BenchmarkRegressionCalculator = {
  calculate,
} as const;
