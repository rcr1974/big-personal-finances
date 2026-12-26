import type {
  RollingReturnPointDto,
  RollingReturnSummaryDto,
  RollingWindowExtremeDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";
import { computeAnnualizedCagrBps, normalizeZero } from "./quantitative-math";

export type RollingWindowMonths = 36 | 60;

export interface CalculateRollingReturnsParams {
  readonly series: ResolvedMonthlySeries;
  readonly windowMonths: RollingWindowMonths;
}

function collectRollingPoints(
  series: ResolvedMonthlySeries,
  windowMonths: RollingWindowMonths,
): RollingReturnPointDto[] {
  const { points } = series;
  if (points.length < windowMonths) {
    return [];
  }

  const rollingPoints: RollingReturnPointDto[] = [];
  let streakStart = 0;

  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    if (current === undefined) {
      continue;
    }

    if (i > 0) {
      const previous = points[i - 1];
      if (previous !== undefined && !current.ym.equals(previous.ym.next())) {
        streakStart = i;
      }
    }

    const streakLength = i - streakStart + 1;
    if (streakLength < windowMonths) {
      continue;
    }

    const windowReturns: number[] = [];
    for (let k = i - windowMonths + 1; k <= i; k += 1) {
      const pt = points[k];
      if (pt !== undefined) {
        windowReturns.push(pt.returnBps);
      }
    }

    const cagrBps = computeAnnualizedCagrBps(windowReturns);
    if (cagrBps !== null) {
      rollingPoints.push({
        endMonth: current.yearMonth,
        cagrBps,
      });
    }
  }

  return rollingPoints;
}

function computeMedianBps(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    const middle = sorted[mid];
    return middle !== undefined ? normalizeZero(middle) : null;
  }

  const left = sorted[mid - 1];
  const right = sorted[mid];
  if (left === undefined || right === undefined) {
    return null;
  }
  return normalizeZero(Math.round((left + right) / 2));
}

function calculate(
  params: CalculateRollingReturnsParams,
): RollingReturnSummaryDto {
  const { series, windowMonths } = params;
  const rollingPoints = collectRollingPoints(series, windowMonths);

  if (rollingPoints.length === 0) {
    return {
      windowMonths,
      windowsCount: 0,
      worst: null,
      medianBps: null,
      best: null,
      positiveWindowsRatio: null,
      points: [],
    };
  }

  let worst: RollingWindowExtremeDto | null = null;
  let best: RollingWindowExtremeDto | null = null;
  let positiveCount = 0;
  const cagrs: number[] = [];

  for (const point of rollingPoints) {
    cagrs.push(point.cagrBps);
    if (point.cagrBps > 0) {
      positiveCount += 1;
    }

    if (
      worst === null ||
      point.cagrBps < worst.cagrBps ||
      (point.cagrBps === worst.cagrBps && point.endMonth > worst.endMonth)
    ) {
      worst = { endMonth: point.endMonth, cagrBps: point.cagrBps };
    }

    if (
      best === null ||
      point.cagrBps > best.cagrBps ||
      (point.cagrBps === best.cagrBps && point.endMonth > best.endMonth)
    ) {
      best = { endMonth: point.endMonth, cagrBps: point.cagrBps };
    }
  }

  return {
    windowMonths,
    windowsCount: rollingPoints.length,
    worst,
    medianBps: computeMedianBps(cagrs),
    best,
    positiveWindowsRatio: positiveCount / rollingPoints.length,
    points: rollingPoints,
  };
}

export const RollingReturnsCalculator = {
  calculate,
} as const;
