import { ReturnMath } from "@/domain/services/ReturnMath";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  AnnualReturnOrigin,
  MonthlyReturnOrigin,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import type {
  InstrumentComparisonSummaryDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";

export interface ComparableInstrumentLike {
  readonly id: string;
  readonly name: string;
  readonly isBenchmark: boolean;
}

export interface AnnualReturnLike {
  readonly instrumentId: string;
  readonly year: number;
  readonly returnBps: number;
  readonly source: ReturnSource;
}

export interface MonthlyReturnLike {
  readonly instrumentId: string;
  readonly yearMonth: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly source: ReturnSource;
}

export interface SummaryDataPoint {
  readonly year: number;
  readonly returnBps: number;
}

export interface EffectiveAnnualResolution {
  readonly year: number;
  readonly returnBps: number | null;
  readonly origin: AnnualReturnOrigin;
  readonly source: ReturnSource | null;
  readonly explicitAnnualReturnBps: number | null;
  readonly explicitAnnualSource: ReturnSource | null;
  readonly monthsWithReturnCount: number;
  readonly months: MonthlyCellDto[];
}

export function sortInstrumentDtos<
  TInstrument extends ComparableInstrumentLike,
>(instruments: readonly TInstrument[]): TInstrument[] {
  return [...instruments].sort((a, b) => {
    if (a.isBenchmark !== b.isBenchmark) {
      return a.isBenchmark ? -1 : 1;
    }
    const byName = a.name.localeCompare(b.name, "es-ES", {
      sensitivity: "base",
    });
    if (byName !== 0) {
      return byName;
    }
    return a.id.localeCompare(b.id);
  });
}

export function calculateSummary(
  dataPoints: readonly SummaryDataPoint[],
): InstrumentComparisonSummaryDto {
  const count = dataPoints.length;
  if (count === 0) {
    return {
      yearsWithData: 0,
      positiveYearsCount: 0,
      cagrBps: null,
      bestYear: null,
      worstYear: null,
      positiveYearsRatio: null,
    };
  }

  let bestYear: { year: number; returnBps: number } | null = null;
  let worstYear: { year: number; returnBps: number } | null = null;
  let positiveCount = 0;
  const returnsBps: number[] = [];

  for (const point of dataPoints) {
    returnsBps.push(point.returnBps);
    if (point.returnBps > 0) {
      positiveCount += 1;
    }

    if (
      bestYear === null ||
      point.returnBps > bestYear.returnBps ||
      (point.returnBps === bestYear.returnBps && point.year > bestYear.year)
    ) {
      bestYear = { year: point.year, returnBps: point.returnBps };
    }

    if (
      worstYear === null ||
      point.returnBps < worstYear.returnBps ||
      (point.returnBps === worstYear.returnBps && point.year > worstYear.year)
    ) {
      worstYear = { year: point.year, returnBps: point.returnBps };
    }
  }

  return {
    yearsWithData: count,
    positiveYearsCount: positiveCount,
    cagrBps: ReturnMath.calculateCagrBps(returnsBps),
    bestYear,
    worstYear,
    positiveYearsRatio: positiveCount / count,
  };
}

export function resolveMonthlyCellReturn(
  ym: YearMonth,
  entry: MonthlyReturnLike,
  monthlyByYm: ReadonlyMap<string, MonthlyReturnLike>,
): {
  readonly effectiveReturnBps: number | null;
  readonly returnOrigin: MonthlyReturnOrigin;
} {
  if (entry.returnBps !== null) {
    return { effectiveReturnBps: entry.returnBps, returnOrigin: "stored" };
  }
  if (entry.closePrice === null) {
    return { effectiveReturnBps: null, returnOrigin: "missing" };
  }

  const prevEntry = monthlyByYm.get(ym.previous().toString());
  if (prevEntry?.closePrice === undefined || prevEntry.closePrice === null) {
    return { effectiveReturnBps: null, returnOrigin: "missing" };
  }

  const derived = ReturnMath.deriveReturnBpsFromPrices(
    prevEntry.closePrice,
    entry.closePrice,
  );
  if (derived === null) {
    return { effectiveReturnBps: null, returnOrigin: "missing" };
  }

  return {
    effectiveReturnBps: derived,
    returnOrigin: "derived_from_price",
  };
}

export function buildMonthlyCellsForYear(
  year: number,
  monthlyByYm: ReadonlyMap<string, MonthlyReturnLike>,
): MonthlyCellDto[] {
  const cells: MonthlyCellDto[] = [];

  for (let month = 1; month <= 12; month += 1) {
    const ym = YearMonth.of(year, month);
    const ymStr = ym.toString();
    const entry = monthlyByYm.get(ymStr);

    if (entry === undefined) {
      cells.push({
        month,
        yearMonth: ymStr,
        closePrice: null,
        storedReturnBps: null,
        effectiveReturnBps: null,
        returnOrigin: "missing",
        source: null,
      });
      continue;
    }

    const { effectiveReturnBps, returnOrigin } = resolveMonthlyCellReturn(
      ym,
      entry,
      monthlyByYm,
    );

    cells.push({
      month,
      yearMonth: ymStr,
      closePrice: entry.closePrice,
      storedReturnBps: entry.returnBps,
      effectiveReturnBps,
      returnOrigin,
      source: entry.source,
    });
  }

  return cells;
}

export function resolveYearRule2B(
  year: number,
  explicitAnnual: AnnualReturnLike | undefined,
  monthlyByYm: ReadonlyMap<string, MonthlyReturnLike>,
): EffectiveAnnualResolution {
  const months = buildMonthlyCellsForYear(year, monthlyByYm);
  const monthlyReturnsBps: number[] = [];

  for (const cell of months) {
    if (cell.effectiveReturnBps !== null) {
      monthlyReturnsBps.push(cell.effectiveReturnBps);
    }
  }

  const monthsWithReturnCount = monthlyReturnsBps.length;

  // Regla 2B: 1) Anual explícito prevalece siempre
  if (explicitAnnual !== undefined) {
    return {
      year,
      returnBps: explicitAnnual.returnBps,
      origin: "explicit",
      source: explicitAnnual.source,
      explicitAnnualReturnBps: explicitAnnual.returnBps,
      explicitAnnualSource: explicitAnnual.source,
      monthsWithReturnCount,
      months,
    };
  }

  // 2) Sin anual explícito, compuesto exacto de 12 meses completos
  if (monthsWithReturnCount === 12) {
    const compounded =
      ReturnMath.compoundMonthlyReturnsToAnnualBps(monthlyReturnsBps);
    if (compounded !== null) {
      return {
        year,
        returnBps: compounded,
        origin: "computed_monthly",
        source: null,
        explicitAnnualReturnBps: null,
        explicitAnnualSource: null,
        monthsWithReturnCount,
        months,
      };
    }
  }

  // 3) En otro caso, N/D (missing)
  return {
    year,
    returnBps: null,
    origin: "missing",
    source: null,
    explicitAnnualReturnBps: null,
    explicitAnnualSource: null,
    monthsWithReturnCount,
    months,
  };
}
