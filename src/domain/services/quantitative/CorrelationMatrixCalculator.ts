import {
  MIN_ANALYTICS_MONTHS,
  type CorrelationCellDto,
  type CorrelationMatrixDto,
} from "@/shared/contracts/quantitative-analytics.contract";
import type { ResolvedMonthlySeries } from "./MonthlyReturnSeriesResolver";
import {
  ZERO_VARIANCE_EPSILON,
  alignCommonMonths,
  roundTo2,
  type AlignedMonthPair,
} from "./quantitative-math";

const LOW_SAMPLE_MONTHS_THRESHOLD = 24;

export interface CalculateCorrelationMatrixParams {
  readonly instrumentIds: readonly string[];
  readonly seriesByInstrumentId: ReadonlyMap<string, ResolvedMonthlySeries>;
}

function computeSamplePearson(pairs: readonly AlignedMonthPair[]): number | null {
  const count = pairs.length;
  if (count < MIN_ANALYTICS_MONTHS) {
    return null;
  }

  let sumA = 0;
  let sumB = 0;
  for (const pair of pairs) {
    sumA += pair.returnA;
    sumB += pair.returnB;
  }
  const meanA = sumA / count;
  const meanB = sumB / count;

  let sAA = 0;
  let sBB = 0;
  let sAB = 0;
  for (const pair of pairs) {
    const diffA = pair.returnA - meanA;
    const diffB = pair.returnB - meanB;
    sAA += diffA * diffA;
    sBB += diffB * diffB;
    sAB += diffA * diffB;
  }

  const varA = sAA / (count - 1);
  const varB = sBB / (count - 1);
  if (varA <= ZERO_VARIANCE_EPSILON || varB <= ZERO_VARIANCE_EPSILON) {
    return null;
  }

  const rawCorr = sAB / (count - 1) / Math.sqrt(varA * varB);
  const clamped = Math.min(1, Math.max(-1, rawCorr));
  return roundTo2(clamped);
}

function buildDiagonalCell(
  instrumentId: string,
  series: ResolvedMonthlySeries | undefined,
): CorrelationCellDto {
  const monthsCount = series?.monthsCount ?? 0;
  const hasEnough = monthsCount >= MIN_ANALYTICS_MONTHS;

  return {
    rowInstrumentId: instrumentId,
    colInstrumentId: instrumentId,
    correlation: hasEnough ? 1 : null,
    commonMonthsCount: monthsCount,
    isLowSample: monthsCount < LOW_SAMPLE_MONTHS_THRESHOLD,
  };
}

function computePairStats(
  seriesA: ResolvedMonthlySeries | undefined,
  seriesB: ResolvedMonthlySeries | undefined,
): {
  readonly correlation: number | null;
  readonly commonMonthsCount: number;
  readonly isLowSample: boolean;
} {
  if (seriesA === undefined || seriesB === undefined) {
    return { correlation: null, commonMonthsCount: 0, isLowSample: true };
  }

  const pairs = alignCommonMonths(seriesA, seriesB);
  const commonMonthsCount = pairs.length;
  const isLowSample = commonMonthsCount < LOW_SAMPLE_MONTHS_THRESHOLD;

  if (commonMonthsCount < MIN_ANALYTICS_MONTHS) {
    return { correlation: null, commonMonthsCount, isLowSample: true };
  }

  return {
    correlation: computeSamplePearson(pairs),
    commonMonthsCount,
    isLowSample,
  };
}

function calculate(
  params: CalculateCorrelationMatrixParams,
): CorrelationMatrixDto {
  const { instrumentIds, seriesByInstrumentId } = params;
  const pairCache = new Map<
    string,
    {
      readonly correlation: number | null;
      readonly commonMonthsCount: number;
      readonly isLowSample: boolean;
    }
  >();

  for (let i = 0; i < instrumentIds.length; i += 1) {
    const idA = instrumentIds[i];
    if (idA === undefined) {
      continue;
    }
    for (let j = i + 1; j < instrumentIds.length; j += 1) {
      const idB = instrumentIds[j];
      if (idB === undefined) {
        continue;
      }
      const stats = computePairStats(
        seriesByInstrumentId.get(idA),
        seriesByInstrumentId.get(idB),
      );
      pairCache.set(`${idA}|${idB}`, stats);
      pairCache.set(`${idB}|${idA}`, stats);
    }
  }

  const cells: CorrelationCellDto[] = [];
  for (const rowId of instrumentIds) {
    for (const colId of instrumentIds) {
      if (rowId === colId) {
        cells.push(buildDiagonalCell(rowId, seriesByInstrumentId.get(rowId)));
        continue;
      }
      const cached = pairCache.get(`${rowId}|${colId}`) ?? {
        correlation: null,
        commonMonthsCount: 0,
        isLowSample: true,
      };
      cells.push({
        rowInstrumentId: rowId,
        colInstrumentId: colId,
        correlation: cached.correlation,
        commonMonthsCount: cached.commonMonthsCount,
        isLowSample: cached.isLowSample,
      });
    }
  }

  return {
    instrumentIds: [...instrumentIds],
    cells,
  };
}

export const CorrelationMatrixCalculator = {
  calculate,
} as const;
