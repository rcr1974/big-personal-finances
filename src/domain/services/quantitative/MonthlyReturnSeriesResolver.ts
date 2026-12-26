import {
  type MonthlyReturnLike,
  resolveMonthlyCellReturn,
} from "@/domain/services/instrument-analytics/rule-2b";
import { YearMonth } from "@/domain/value-objects/YearMonth";

export interface EffectiveMonthlyReturn {
  readonly yearMonth: string;
  readonly ym: YearMonth;
  readonly returnBps: number;
  readonly origin: "stored" | "derived_from_price";
}

export interface ResolvedMonthlySeries {
  readonly instrumentId: string;
  readonly points: readonly EffectiveMonthlyReturn[];
  readonly monthsCount: number;
  readonly hasMonthlyGaps: boolean;
  readonly byYearMonth: ReadonlyMap<string, number>;
}

export interface ResolveInstrumentSeriesParams {
  readonly instrumentId: string;
  readonly monthlyReturns: readonly MonthlyReturnLike[];
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
}

export interface ResolveManySeriesParams {
  readonly instrumentIds: readonly string[];
  readonly monthlyReturns: readonly MonthlyReturnLike[];
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
}

function isYearInRange(
  year: number,
  fromYear: number | undefined,
  toYear: number | undefined,
): boolean {
  if (fromYear !== undefined && year < fromYear) {
    return false;
  }
  if (toYear !== undefined && year > toYear) {
    return false;
  }
  return true;
}

function detectMonthlyGaps(points: readonly EffectiveMonthlyReturn[]): boolean {
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (prev !== undefined && curr !== undefined && !curr.ym.equals(prev.ym.next())) {
      return true;
    }
  }
  return false;
}

function resolveForInstrument(
  params: ResolveInstrumentSeriesParams,
): ResolvedMonthlySeries {
  const { instrumentId, monthlyReturns, fromYear, toYear } = params;

  const monthlyByYm = new Map<string, MonthlyReturnLike>();
  for (const row of monthlyReturns) {
    if (row.instrumentId === instrumentId) {
      monthlyByYm.set(row.yearMonth, row);
    }
  }

  const parsedEntries = [...monthlyByYm.values()]
    .map((entry) => ({ entry, ym: YearMonth.parse(entry.yearMonth) }))
    .sort((a, b) => a.ym.compareTo(b.ym));

  const points: EffectiveMonthlyReturn[] = [];
  const byYearMonth = new Map<string, number>();

  for (const { entry, ym } of parsedEntries) {
    if (!isYearInRange(ym.year, fromYear, toYear)) {
      continue;
    }

    const { effectiveReturnBps, returnOrigin } = resolveMonthlyCellReturn(
      ym,
      entry,
      monthlyByYm,
    );

    if (effectiveReturnBps === null || returnOrigin === "missing") {
      continue;
    }

    points.push({
      yearMonth: entry.yearMonth,
      ym,
      returnBps: effectiveReturnBps,
      origin: returnOrigin,
    });
    byYearMonth.set(entry.yearMonth, effectiveReturnBps);
  }

  return {
    instrumentId,
    points,
    monthsCount: points.length,
    hasMonthlyGaps: detectMonthlyGaps(points),
    byYearMonth,
  };
}

function resolveMany(
  params: ResolveManySeriesParams,
): ReadonlyMap<string, ResolvedMonthlySeries> {
  const { instrumentIds, monthlyReturns, fromYear, toYear } = params;
  const rowsByInstrument = new Map<string, MonthlyReturnLike[]>();

  for (const row of monthlyReturns) {
    const bucket = rowsByInstrument.get(row.instrumentId);
    if (bucket === undefined) {
      rowsByInstrument.set(row.instrumentId, [row]);
    } else {
      bucket.push(row);
    }
  }

  const resolved = new Map<string, ResolvedMonthlySeries>();
  for (const instrumentId of instrumentIds) {
    resolved.set(
      instrumentId,
      resolveForInstrument({
        instrumentId,
        monthlyReturns: rowsByInstrument.get(instrumentId) ?? [],
        fromYear,
        toYear,
      }),
    );
  }

  return resolved;
}

function buildMonthsTimeline(
  seriesList: readonly ResolvedMonthlySeries[],
): string[] {
  const uniqueMonths = new Set<string>();
  for (const series of seriesList) {
    for (const point of series.points) {
      uniqueMonths.add(point.yearMonth);
    }
  }

  return [...uniqueMonths].sort((a, b) => a.localeCompare(b));
}

function emptySeries(instrumentId: string): ResolvedMonthlySeries {
  return {
    instrumentId,
    points: [],
    monthsCount: 0,
    hasMonthlyGaps: false,
    byYearMonth: new Map(),
  };
}

function getOrEmpty(
  seriesMap: ReadonlyMap<string, ResolvedMonthlySeries>,
  instrumentId: string,
): ResolvedMonthlySeries {
  return seriesMap.get(instrumentId) ?? emptySeries(instrumentId);
}

export const MonthlyReturnSeriesResolver = {
  emptySeries,
  getOrEmpty,
  resolveForInstrument,
  resolveMany,
  buildMonthsTimeline,
} as const;
