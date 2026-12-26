import type { MarketRegime } from "@/shared/contracts/enums.contract";
import {
  CRISIS_DRAWDOWN_THRESHOLD_BPS,
  MIN_ANALYTICS_MONTHS,
  type CrisisEpisodeDto,
  type CrisisEpisodeInstrumentResultDto,
  type RegimeBandDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { DrawdownTrajectoryPoint } from "./DrawdownCalculator";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";
import {
  computeCompoundReturnBps,
  diffCalendarMonths,
  normalizeZero,
} from "./quantitative-math";

export interface DetectMarketRegimesParams {
  readonly benchmarkTrajectory: readonly DrawdownTrajectoryPoint[];
  readonly instrumentSeriesList: readonly ResolvedMonthlySeries[];
}

export interface MarketRegimeDetectionResult {
  readonly regimeBands: RegimeBandDto[];
  readonly crisisEpisodes: CrisisEpisodeDto[];
}

interface RawCrisisExcursion {
  readonly peakIndex: number | null;
  readonly startIndex: number;
  readonly troughIndex: number;
  readonly recoveryIndex: number | null;
  readonly minDrawdownBps: number;
}

function findCrisisExcursions(
  trajectory: readonly DrawdownTrajectoryPoint[],
): readonly RawCrisisExcursion[] {
  const excursions: RawCrisisExcursion[] = [];
  let lastPeakIndex: number | null = null;
  let i = 0;

  while (i < trajectory.length) {
    const pt = trajectory[i];
    if (pt === undefined) break;
    if (pt.drawdownBps === 0) {
      lastPeakIndex = i;
      i += 1;
      continue;
    }

    const startIndex = i;
    let troughIndex = i;
    let minDrawdownBps = pt.drawdownBps;

    while (i < trajectory.length) {
      const curr = trajectory[i];
      if (curr === undefined || curr.drawdownBps === 0) break;
      if (curr.drawdownBps < minDrawdownBps) {
        minDrawdownBps = curr.drawdownBps;
        troughIndex = i;
      }
      i += 1;
    }

    const recoveryIndex = i < trajectory.length ? i : null;
    if (minDrawdownBps <= CRISIS_DRAWDOWN_THRESHOLD_BPS) {
      excursions.push({
        peakIndex: lastPeakIndex,
        startIndex,
        troughIndex,
        recoveryIndex,
        minDrawdownBps,
      });
    }
    if (recoveryIndex !== null) {
      lastPeakIndex = recoveryIndex;
      i = recoveryIndex + 1;
    }
  }

  return excursions;
}

function buildRegimeBands(
  trajectory: readonly DrawdownTrajectoryPoint[],
  excursions: readonly RawCrisisExcursion[],
): RegimeBandDto[] {
  const regimes: MarketRegime[] = trajectory.map(() => "growth");

  for (const ex of excursions) {
    for (let i = ex.startIndex; i <= ex.troughIndex; i += 1) {
      regimes[i] = "crisis";
    }
    const recoveryEnd = ex.recoveryIndex ?? trajectory.length - 1;
    for (let i = ex.troughIndex + 1; i <= recoveryEnd; i += 1) {
      regimes[i] = "recovery";
    }
  }

  const bands: RegimeBandDto[] = [];
  for (let i = 0; i < trajectory.length; i += 1) {
    const point = trajectory[i];
    const regime = regimes[i];
    if (point === undefined || regime === undefined) continue;

    const last = bands[bands.length - 1];
    if (last !== undefined && last.regime === regime) {
      bands[bands.length - 1] = { ...last, toMonth: point.yearMonth };
    } else {
      bands.push({ regime, fromMonth: point.yearMonth, toMonth: point.yearMonth });
    }
  }
  return bands;
}

function evaluateInstrumentInWindow(
  series: ResolvedMonthlySeries,
  windowMonths: readonly string[],
  benchmarkDrawdownBps: number,
): CrisisEpisodeInstrumentResultDto {
  const returnsBps: number[] = [];
  for (const ym of windowMonths) {
    const bps = series.byYearMonth.get(ym);
    if (bps === undefined) {
      return {
        instrumentId: series.instrumentId,
        drawdownBps: null,
        diffVsBenchmarkBps: null,
      };
    }
    returnsBps.push(bps);
  }

  const compounded = computeCompoundReturnBps(returnsBps);
  return {
    instrumentId: series.instrumentId,
    drawdownBps: compounded,
    diffVsBenchmarkBps:
      compounded !== null
        ? normalizeZero(compounded - benchmarkDrawdownBps)
        : null,
  };
}

function buildCrisisEpisode(
  trajectory: readonly DrawdownTrajectoryPoint[],
  ex: RawCrisisExcursion,
  instrumentSeriesList: readonly ResolvedMonthlySeries[],
): CrisisEpisodeDto | null {
  const peakPt = ex.peakIndex !== null ? trajectory[ex.peakIndex] : trajectory[0];
  const troughPt = trajectory[ex.troughIndex];
  if (peakPt === undefined || troughPt === undefined) return null;

  const recoveryPt =
    ex.recoveryIndex !== null ? (trajectory[ex.recoveryIndex] ?? null) : null;
  const windowMonths = trajectory
    .slice(ex.startIndex, ex.troughIndex + 1)
    .map((pt) => pt.yearMonth);

  return {
    id: `${peakPt.yearMonth}_${troughPt.yearMonth}`,
    peakMonth: peakPt.yearMonth,
    troughMonth: troughPt.yearMonth,
    recoveryMonth: recoveryPt?.yearMonth ?? null,
    isRecovered: recoveryPt !== null,
    totalDurationMonths:
      recoveryPt !== null
        ? Math.max(1, diffCalendarMonths(peakPt.ym, recoveryPt.ym))
        : null,
    benchmarkDrawdownBps: ex.minDrawdownBps,
    instrumentResults: instrumentSeriesList.map((series) =>
      evaluateInstrumentInWindow(series, windowMonths, ex.minDrawdownBps),
    ),
  };
}

function detect(params: DetectMarketRegimesParams): MarketRegimeDetectionResult {
  const { benchmarkTrajectory, instrumentSeriesList } = params;
  if (benchmarkTrajectory.length < MIN_ANALYTICS_MONTHS) {
    return { regimeBands: [], crisisEpisodes: [] };
  }

  const excursions = findCrisisExcursions(benchmarkTrajectory);
  const regimeBands = buildRegimeBands(benchmarkTrajectory, excursions);
  const crisisEpisodes = excursions
    .map((ex) => buildCrisisEpisode(benchmarkTrajectory, ex, instrumentSeriesList))
    .filter((ep): ep is CrisisEpisodeDto => ep !== null)
    .sort((a, b) => {
      const byTrough = b.troughMonth.localeCompare(a.troughMonth);
      return byTrough !== 0 ? byTrough : b.peakMonth.localeCompare(a.peakMonth);
    });

  return { regimeBands, crisisEpisodes };
}

export const MarketRegimeDetector = {
  detect,
} as const;
