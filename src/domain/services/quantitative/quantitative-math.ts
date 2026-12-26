import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";

export const BPS_SCALE = 10000;
export const MIN_RETURN_BPS = -10000;
export const MAX_RETURN_BPS = 1000000;
export const ZERO_VARIANCE_EPSILON = 1e-15;

export function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

export function roundTo2(value: number): number {
  return normalizeZero(Math.round(value * 100) / 100);
}

export function bpsToRatio(bps: number): number {
  return bps / BPS_SCALE;
}

export function monthlyRiskFreeRate(riskFreeRateBps: number): number {
  const annualRate = riskFreeRateBps / BPS_SCALE;
  return Math.pow(1 + annualRate, 1 / 12) - 1;
}

export function diffCalendarMonths(fromYm: YearMonth, toYm: YearMonth): number {
  return (toYm.year - fromYm.year) * 12 + (toYm.month - fromYm.month);
}

export interface AlignedMonthPair {
  readonly yearMonth: string;
  readonly returnA: number;
  readonly returnB: number;
}

export function alignCommonMonths(
  seriesA: ResolvedMonthlySeries,
  seriesB: ResolvedMonthlySeries,
): readonly AlignedMonthPair[] {
  const pairs: AlignedMonthPair[] = [];
  for (const point of seriesA.points) {
    const otherBps = seriesB.byYearMonth.get(point.yearMonth);
    if (otherBps !== undefined) {
      pairs.push({
        yearMonth: point.yearMonth,
        returnA: bpsToRatio(point.returnBps),
        returnB: bpsToRatio(otherBps),
      });
    }
  }
  return pairs;
}

export function computeAnnualizedCagrBps(
  returnsBps: readonly number[],
): number | null {
  const count = returnsBps.length;
  if (count === 0) {
    return null;
  }

  let logSum = 0;
  for (const bps of returnsBps) {
    if (!Number.isSafeInteger(bps) || bps <= MIN_RETURN_BPS) {
      return null;
    }
    logSum += Math.log1p(bps / BPS_SCALE);
  }

  const cagr = Math.expm1((logSum * 12) / count);
  if (!Number.isFinite(cagr)) {
    return null;
  }

  const rounded = Math.round(cagr * BPS_SCALE);
  if (
    !Number.isSafeInteger(rounded) ||
    rounded < MIN_RETURN_BPS ||
    rounded > MAX_RETURN_BPS
  ) {
    return null;
  }

  return normalizeZero(rounded);
}

export function computeCompoundReturnBps(
  returnsBps: readonly number[],
): number | null {
  if (returnsBps.length === 0) {
    return null;
  }

  let factor = 1;
  for (const bps of returnsBps) {
    if (!Number.isSafeInteger(bps) || bps < MIN_RETURN_BPS) {
      return null;
    }
    factor *= 1 + bps / BPS_SCALE;
  }

  const compound = factor - 1;
  if (!Number.isFinite(compound)) {
    return null;
  }

  return normalizeZero(Math.round(compound * BPS_SCALE));
}
