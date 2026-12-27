import type { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  MIN_ANALYTICS_MONTHS,
  type DrawdownSummaryDto,
  type MonthlySeriesPointDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";
import {
  BPS_SCALE,
  bpsToRatio,
  diffCalendarMonths,
  normalizeZero,
  roundTo2,
} from "./quantitative-math";

export interface DrawdownTrajectoryPoint {
  readonly yearMonth: string;
  readonly ym: YearMonth;
  readonly value: number;
  readonly peak: number;
  readonly drawdownBps: number;
}

export interface DrawdownAnalysis {
  readonly monthlySeries: MonthlySeriesPointDto[];
  readonly trajectory: readonly DrawdownTrajectoryPoint[];
  readonly summary: DrawdownSummaryDto;
}

const EMPTY_DRAWDOWN_SUMMARY: DrawdownSummaryDto = {
  maxDrawdownBps: null,
  peakMonth: null,
  troughMonth: null,
  recoveryMonth: null,
  monthsToRecovery: null,
  totalDurationMonths: null,
  monthsSinceTrough: null,
  isRecovered: null,
};

const MAX_TRAJECTORY_VALUE = 1e100;

function buildTrajectory(series: ResolvedMonthlySeries): {
  readonly monthlySeries: MonthlySeriesPointDto[];
  readonly trajectory: DrawdownTrajectoryPoint[];
} {
  const monthlySeries: MonthlySeriesPointDto[] = [];
  const trajectory: DrawdownTrajectoryPoint[] = [];

  let value = 100;
  let peak = 100;

  for (const point of series.points) {
    const nextValue = value * (1 + bpsToRatio(point.returnBps));
    if (!Number.isFinite(nextValue) || nextValue > MAX_TRAJECTORY_VALUE) {
      value = MAX_TRAJECTORY_VALUE;
    } else {
      value = Math.max(0, nextValue);
    }
    if (value > peak) {
      peak = value;
    }

    const rawRatio = peak > 0 ? value / peak - 1 : -1;
    const drawdownRatio = Number.isFinite(rawRatio) ? rawRatio : -1;
    const drawdownBps = normalizeZero(
      Math.max(-BPS_SCALE, Math.min(0, Math.round(drawdownRatio * BPS_SCALE))),
    );
    const rawBase100 = roundTo2(value);
    const base100 = Number.isFinite(rawBase100)
      ? Math.max(0, rawBase100)
      : MAX_TRAJECTORY_VALUE;

    monthlySeries.push({
      yearMonth: point.yearMonth,
      base100,
      drawdownBps,
    });
    trajectory.push({
      yearMonth: point.yearMonth,
      ym: point.ym,
      value,
      peak,
      drawdownBps,
    });
  }

  return { monthlySeries, trajectory };
}

function findTroughIndex(
  trajectory: readonly DrawdownTrajectoryPoint[],
): { readonly troughIndex: number; readonly maxDrawdownBps: number } {
  let maxDrawdownBps = 0;
  let troughIndex = -1;

  for (let i = 0; i < trajectory.length; i += 1) {
    const point = trajectory[i];
    if (point !== undefined && point.drawdownBps < maxDrawdownBps) {
      maxDrawdownBps = point.drawdownBps;
      troughIndex = i;
    }
  }

  return { troughIndex, maxDrawdownBps };
}

function findPeakPointBeforeTrough(
  trajectory: readonly DrawdownTrajectoryPoint[],
  troughIndex: number,
  troughPoint: DrawdownTrajectoryPoint,
): DrawdownTrajectoryPoint {
  for (let i = troughIndex - 1; i >= 0; i -= 1) {
    const point = trajectory[i];
    if (point !== undefined && point.value >= troughPoint.peak) {
      return point;
    }
  }
  return trajectory[0] ?? troughPoint;
}

function findRecoveryPointAfterTrough(
  trajectory: readonly DrawdownTrajectoryPoint[],
  troughIndex: number,
  troughPeak: number,
): DrawdownTrajectoryPoint | null {
  for (let i = troughIndex + 1; i < trajectory.length; i += 1) {
    const point = trajectory[i];
    if (
      point !== undefined &&
      (point.value >= troughPeak || point.drawdownBps === 0)
    ) {
      return point;
    }
  }
  return null;
}

function buildSummary(
  trajectory: readonly DrawdownTrajectoryPoint[],
): DrawdownSummaryDto {
  if (trajectory.length < MIN_ANALYTICS_MONTHS) {
    return { ...EMPTY_DRAWDOWN_SUMMARY };
  }

  const { troughIndex, maxDrawdownBps } = findTroughIndex(trajectory);
  if (maxDrawdownBps === 0 || troughIndex < 0) {
    return {
      ...EMPTY_DRAWDOWN_SUMMARY,
      maxDrawdownBps: 0,
      isRecovered: true,
    };
  }

  const troughPoint = trajectory[troughIndex];
  const lastPoint = trajectory[trajectory.length - 1];
  if (troughPoint === undefined || lastPoint === undefined) {
    return { ...EMPTY_DRAWDOWN_SUMMARY };
  }

  const peakPoint = findPeakPointBeforeTrough(
    trajectory,
    troughIndex,
    troughPoint,
  );
  const recoveryPoint = findRecoveryPointAfterTrough(
    trajectory,
    troughIndex,
    troughPoint.peak,
  );

  if (recoveryPoint === null) {
    return {
      maxDrawdownBps,
      peakMonth: peakPoint.yearMonth,
      troughMonth: troughPoint.yearMonth,
      recoveryMonth: null,
      monthsToRecovery: null,
      totalDurationMonths: null,
      monthsSinceTrough: diffCalendarMonths(troughPoint.ym, lastPoint.ym),
      isRecovered: false,
    };
  }

  return {
    maxDrawdownBps,
    peakMonth: peakPoint.yearMonth,
    troughMonth: troughPoint.yearMonth,
    recoveryMonth: recoveryPoint.yearMonth,
    monthsToRecovery: diffCalendarMonths(troughPoint.ym, recoveryPoint.ym),
    totalDurationMonths: diffCalendarMonths(peakPoint.ym, recoveryPoint.ym),
    monthsSinceTrough: null,
    isRecovered: true,
  };
}

function analyze(series: ResolvedMonthlySeries): DrawdownAnalysis {
  const { monthlySeries, trajectory } = buildTrajectory(series);
  const summary = buildSummary(trajectory);

  return {
    monthlySeries,
    trajectory,
    summary,
  };
}

export const DrawdownCalculator = {
  analyze,
} as const;
