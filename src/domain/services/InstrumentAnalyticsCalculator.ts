import { ValidationError } from "@/domain/errors/DomainError";
import { ReturnMath } from "@/domain/services/ReturnMath";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  AnnualReturnOrigin,
  MonthlyReturnOrigin,
  ReturnSource,
} from "@/shared/contracts/enums.contract";
import type {
  AnalysisInstrumentDto,
  InstrumentAnnualCellDto,
  InstrumentComparisonSummaryDto,
  InstrumentDetailYearRowDto,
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

export interface BuildInstrumentComparisonParams<
  TInstrument extends ComparableInstrumentLike = AnalysisInstrumentDto,
> {
  readonly instruments: readonly TInstrument[];
  readonly annualReturns: readonly AnnualReturnLike[];
  readonly monthlyReturns?: readonly MonthlyReturnLike[] | undefined;
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
}

export interface ComparisonRowResult<
  TInstrument extends ComparableInstrumentLike,
> {
  instrument: TInstrument;
  cellsByYear: Record<string, InstrumentAnnualCellDto>;
  base100ByYear: Record<string, number | null>;
  summary: InstrumentComparisonSummaryDto;
}

export interface ComparisonResult<
  TInstrument extends ComparableInstrumentLike,
> {
  years: number[];
  availableMinYear: number | null;
  availableMaxYear: number | null;
  onlyCommonYears: boolean;
  commonYearsCount: number;
  rows: ComparisonRowResult<TInstrument>[];
}

export interface BuildInstrumentDetailParams<
  TInstrument extends ComparableInstrumentLike = AnalysisInstrumentDto,
> {
  readonly instrument: TInstrument;
  readonly annualReturns: readonly AnnualReturnLike[];
  readonly monthlyReturns: readonly MonthlyReturnLike[];
  readonly selectedYear?: number | undefined;
}

export interface DetailResult<TInstrument extends ComparableInstrumentLike> {
  instrument: TInstrument;
  availableYears: number[];
  selectedYear: number | null;
  yearRows: InstrumentDetailYearRowDto[];
  selectedYearSeries: MonthlyCellDto[];
  summary: InstrumentComparisonSummaryDto;
}

interface SummaryDataPoint {
  readonly year: number;
  readonly returnBps: number;
}

interface EffectiveAnnualResolution {
  readonly year: number;
  readonly returnBps: number | null;
  readonly origin: AnnualReturnOrigin;
  readonly source: ReturnSource | null;
  readonly explicitAnnualReturnBps: number | null;
  readonly explicitAnnualSource: ReturnSource | null;
  readonly monthsWithReturnCount: number;
  readonly months: MonthlyCellDto[];
}

function sortInstrumentDtos<TInstrument extends ComparableInstrumentLike>(
  instruments: readonly TInstrument[],
): TInstrument[] {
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

function calculateSummary(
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

function buildMonthlyCellsForYear(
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

    let effectiveReturnBps: number | null = null;
    let returnOrigin: MonthlyReturnOrigin = "missing";

    if (entry.returnBps !== null) {
      effectiveReturnBps = entry.returnBps;
      returnOrigin = "stored";
    } else if (entry.closePrice !== null) {
      const prevYmStr = ym.previous().toString();
      const prevEntry = monthlyByYm.get(prevYmStr);
      if (prevEntry !== undefined && prevEntry.closePrice !== null) {
        const derived = ReturnMath.deriveReturnBpsFromPrices(
          prevEntry.closePrice,
          entry.closePrice,
        );
        if (derived !== null) {
          effectiveReturnBps = derived;
          returnOrigin = "derived_from_price";
        }
      }
    }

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

function resolveYearRule2B(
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

  // Regla 2B:
  // 1. Anual explícito prevalece siempre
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

  // 2. Sin anual explícito, compuesto exacto de 12 meses completos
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

  // 3. En otro caso, N/D (missing)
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

function buildComparison<
  TInstrument extends ComparableInstrumentLike = AnalysisInstrumentDto,
>(
  params: BuildInstrumentComparisonParams<TInstrument>,
): ComparisonResult<TInstrument> {
  const { fromYear, toYear } = params;
  const onlyCommonYears = params.onlyCommonYears ?? false;

  if (fromYear !== undefined && toYear !== undefined && fromYear > toYear) {
    throw new ValidationError(
      "El año inicial no puede ser mayor que el año final.",
      { fromYear, toYear },
    );
  }

  const sortedInstruments = sortInstrumentDtos(params.instruments);
  const instrumentIds = new Set(sortedInstruments.map((i) => i.id));

  const annualByInstrument = new Map<string, Map<number, AnnualReturnLike>>();
  const monthlyByInstrument = new Map<string, Map<string, MonthlyReturnLike>>();
  const candidateYearsByInstrument = new Map<string, Set<number>>();

  for (const instrument of sortedInstruments) {
    annualByInstrument.set(instrument.id, new Map());
    monthlyByInstrument.set(instrument.id, new Map());
    candidateYearsByInstrument.set(instrument.id, new Set());
  }

  for (const entry of params.annualReturns) {
    if (!instrumentIds.has(entry.instrumentId)) {
      continue;
    }
    annualByInstrument.get(entry.instrumentId)?.set(entry.year, entry);
    candidateYearsByInstrument.get(entry.instrumentId)?.add(entry.year);
  }

  for (const entry of params.monthlyReturns ?? []) {
    if (!instrumentIds.has(entry.instrumentId)) {
      continue;
    }
    monthlyByInstrument.get(entry.instrumentId)?.set(entry.yearMonth, entry);
    const year = YearMonth.parse(entry.yearMonth).year;
    candidateYearsByInstrument.get(entry.instrumentId)?.add(year);
  }

  // Resolver Regla 2B por (instrumento, año) para todos los años candidatos
  const effectiveCellsByInstrument = new Map<
    string,
    Map<number, InstrumentAnnualCellDto>
  >();

  let availableMinYear: number | null = null;
  let availableMaxYear: number | null = null;

  for (const instrument of sortedInstruments) {
    const annualMap = annualByInstrument.get(instrument.id) ?? new Map();
    const monthlyMap = monthlyByInstrument.get(instrument.id) ?? new Map();
    const candidateYears =
      candidateYearsByInstrument.get(instrument.id) ?? new Set<number>();

    const effectiveMap = new Map<number, InstrumentAnnualCellDto>();
    for (const year of candidateYears) {
      const resolved = resolveYearRule2B(year, annualMap.get(year), monthlyMap);
      if (resolved.returnBps !== null) {
        effectiveMap.set(year, {
          year,
          returnBps: resolved.returnBps,
          origin: resolved.origin,
          source: resolved.source,
        });
        if (availableMinYear === null || year < availableMinYear) {
          availableMinYear = year;
        }
        if (availableMaxYear === null || year > availableMaxYear) {
          availableMaxYear = year;
        }
      }
    }
    effectiveCellsByInstrument.set(instrument.id, effectiveMap);
  }

  const years: number[] = [];
  if (availableMinYear !== null && availableMaxYear !== null) {
    const startYear =
      fromYear !== undefined
        ? Math.max(fromYear, availableMinYear)
        : availableMinYear;
    const endYear =
      toYear !== undefined
        ? Math.min(toYear, availableMaxYear)
        : availableMaxYear;

    for (let year = startYear; year <= endYear; year += 1) {
      years.push(year);
    }
  }

  const commonYears: number[] =
    sortedInstruments.length === 0
      ? []
      : years.filter((year) =>
          sortedInstruments.every((instrument) =>
            effectiveCellsByInstrument.get(instrument.id)?.has(year),
          ),
        );

  const summaryTargetYears = onlyCommonYears ? commonYears : years;

  const rows: ComparisonRowResult<TInstrument>[] = sortedInstruments.map(
    (instrument) => {
      const effectiveMap = effectiveCellsByInstrument.get(instrument.id);
      const cellsByYear: Record<string, InstrumentAnnualCellDto> = {};
      const returnBpsByYear = new Map<number, number | null>();

      for (const year of years) {
        const cell = effectiveMap?.get(year);
        if (cell !== undefined) {
          cellsByYear[String(year)] = cell;
          returnBpsByYear.set(year, cell.returnBps);
        } else {
          cellsByYear[String(year)] = {
            year,
            returnBps: null,
            origin: "missing",
            source: null,
          };
          returnBpsByYear.set(year, null);
        }
      }

      const summaryPoints: SummaryDataPoint[] = [];
      for (const year of summaryTargetYears) {
        const cell = effectiveMap?.get(year);
        if (cell !== undefined && cell.returnBps !== null) {
          summaryPoints.push({ year, returnBps: cell.returnBps });
        }
      }

      return {
        instrument,
        cellsByYear,
        base100ByYear: ReturnMath.calculateBase100ByYear(
          years,
          returnBpsByYear,
        ),
        summary: calculateSummary(summaryPoints),
      };
    },
  );

  return {
    years,
    availableMinYear,
    availableMaxYear,
    onlyCommonYears,
    commonYearsCount: commonYears.length,
    rows,
  };
}

function buildDetail<
  TInstrument extends ComparableInstrumentLike = AnalysisInstrumentDto,
>(params: BuildInstrumentDetailParams<TInstrument>): DetailResult<TInstrument> {
  const { instrument, annualReturns, monthlyReturns } = params;

  const annualByYear = new Map<number, AnnualReturnLike>();
  const monthlyByYm = new Map<string, MonthlyReturnLike>();
  const allYearsSet = new Set<number>();
  const monthlyYearsSet = new Set<number>();

  for (const entry of annualReturns) {
    if (entry.instrumentId !== instrument.id) {
      continue;
    }
    annualByYear.set(entry.year, entry);
    allYearsSet.add(entry.year);
  }

  for (const entry of monthlyReturns) {
    if (entry.instrumentId !== instrument.id) {
      continue;
    }
    monthlyByYm.set(entry.yearMonth, entry);
    const year = YearMonth.parse(entry.yearMonth).year;
    allYearsSet.add(year);
    monthlyYearsSet.add(year);
  }

  // Años disponibles ordenados descendentemente (más reciente primero)
  const availableYears = [...allYearsSet].sort((a, b) => b - a);
  const monthlyYearsDesc = [...monthlyYearsSet].sort((a, b) => b - a);

  const selectedYear =
    params.selectedYear !== undefined
      ? params.selectedYear
      : (monthlyYearsDesc[0] ?? availableYears[0] ?? null);

  const yearRows: InstrumentDetailYearRowDto[] = [];
  const summaryPointsAsc: SummaryDataPoint[] = [];

  for (const year of availableYears) {
    const resolved = resolveYearRule2B(year, annualByYear.get(year), monthlyByYm);
    yearRows.push({
      year: resolved.year,
      months: resolved.months,
      explicitAnnualReturnBps: resolved.explicitAnnualReturnBps,
      explicitAnnualSource: resolved.explicitAnnualSource,
      effectiveAnnualReturnBps: resolved.returnBps,
      annualOrigin: resolved.origin,
      monthsWithReturnCount: resolved.monthsWithReturnCount,
    });
  }

  // Orden ascendente para el cálculo del resumen anual efectivo
  for (let i = yearRows.length - 1; i >= 0; i -= 1) {
    const row = yearRows[i];
    if (row !== undefined && row.effectiveAnnualReturnBps !== null) {
      summaryPointsAsc.push({
        year: row.year,
        returnBps: row.effectiveAnnualReturnBps,
      });
    }
  }

  let selectedYearSeries: MonthlyCellDto[] = [];
  if (selectedYear !== null) {
    const existingRow = yearRows.find((row) => row.year === selectedYear);
    selectedYearSeries =
      existingRow !== undefined
        ? existingRow.months
        : buildMonthlyCellsForYear(selectedYear, monthlyByYm);
  }

  return {
    instrument,
    availableYears,
    selectedYear,
    yearRows,
    selectedYearSeries,
    summary: calculateSummary(summaryPointsAsc),
  };
}

export const InstrumentAnalyticsCalculator = {
  buildComparison,
  buildDetail,
} as const;
