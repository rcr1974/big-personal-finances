import { ValidationError } from "@/domain/errors/DomainError";
import { ReturnMath } from "@/domain/services/ReturnMath";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  AnalysisInstrumentDto,
  InstrumentAnnualCellDto,
  InstrumentComparisonSummaryDto,
  InstrumentDetailYearRowDto,
  MonthlyCellDto,
} from "@/shared/contracts/instruments.contract";
import {
  buildMonthlyCellsForYear,
  calculateSummary,
  resolveYearRule2B,
  sortInstrumentDtos,
  type AnnualReturnLike,
  type ComparableInstrumentLike,
  type MonthlyReturnLike,
  type SummaryDataPoint,
} from "./instrument-analytics/rule-2b";

export type { AnnualReturnLike, ComparableInstrumentLike, MonthlyReturnLike };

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

interface IndexedInstrumentReturns {
  readonly annualByInstrument: Map<string, Map<number, AnnualReturnLike>>;
  readonly monthlyByInstrument: Map<string, Map<string, MonthlyReturnLike>>;
  readonly candidateYearsByInstrument: Map<string, Set<number>>;
}

function indexReturnsByInstrument<TInstrument extends ComparableInstrumentLike>(
  instruments: readonly TInstrument[],
  annualReturns: readonly AnnualReturnLike[],
  monthlyReturns: readonly MonthlyReturnLike[],
): IndexedInstrumentReturns {
  const instrumentIds = new Set(instruments.map((i) => i.id));
  const annualByInstrument = new Map<string, Map<number, AnnualReturnLike>>();
  const monthlyByInstrument = new Map<string, Map<string, MonthlyReturnLike>>();
  const candidateYearsByInstrument = new Map<string, Set<number>>();

  for (const instrument of instruments) {
    annualByInstrument.set(instrument.id, new Map());
    monthlyByInstrument.set(instrument.id, new Map());
    candidateYearsByInstrument.set(instrument.id, new Set());
  }

  for (const entry of annualReturns) {
    if (!instrumentIds.has(entry.instrumentId)) {
      continue;
    }
    annualByInstrument.get(entry.instrumentId)?.set(entry.year, entry);
    candidateYearsByInstrument.get(entry.instrumentId)?.add(entry.year);
  }

  for (const entry of monthlyReturns) {
    if (!instrumentIds.has(entry.instrumentId)) {
      continue;
    }
    monthlyByInstrument.get(entry.instrumentId)?.set(entry.yearMonth, entry);
    const year = YearMonth.parse(entry.yearMonth).year;
    candidateYearsByInstrument.get(entry.instrumentId)?.add(year);
  }

  return {
    annualByInstrument,
    monthlyByInstrument,
    candidateYearsByInstrument,
  };
}

function resolveEffectiveCellsByInstrument<
  TInstrument extends ComparableInstrumentLike,
>(
  instruments: readonly TInstrument[],
  indexed: IndexedInstrumentReturns,
): {
  readonly effectiveCellsByInstrument: Map<
    string,
    Map<number, InstrumentAnnualCellDto>
  >;
  readonly availableMinYear: number | null;
  readonly availableMaxYear: number | null;
} {
  const effectiveCellsByInstrument = new Map<
    string,
    Map<number, InstrumentAnnualCellDto>
  >();
  let availableMinYear: number | null = null;
  let availableMaxYear: number | null = null;

  for (const instrument of instruments) {
    const annualMap = indexed.annualByInstrument.get(instrument.id) ?? new Map();
    const monthlyMap =
      indexed.monthlyByInstrument.get(instrument.id) ?? new Map();
    const candidateYears =
      indexed.candidateYearsByInstrument.get(instrument.id) ?? new Set<number>();

    const effectiveMap = new Map<number, InstrumentAnnualCellDto>();
    for (const year of candidateYears) {
      const resolved = resolveYearRule2B(year, annualMap.get(year), monthlyMap);
      if (resolved.returnBps === null) {
        continue;
      }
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
    effectiveCellsByInstrument.set(instrument.id, effectiveMap);
  }

  return { effectiveCellsByInstrument, availableMinYear, availableMaxYear };
}

function buildComparisonYearRange(
  availableMinYear: number | null,
  availableMaxYear: number | null,
  fromYear: number | undefined,
  toYear: number | undefined,
): number[] {
  if (availableMinYear === null || availableMaxYear === null) {
    return [];
  }
  const startYear =
    fromYear !== undefined
      ? Math.max(fromYear, availableMinYear)
      : availableMinYear;
  const endYear =
    toYear !== undefined ? Math.min(toYear, availableMaxYear) : availableMaxYear;

  const years: number[] = [];
  for (let year = startYear; year <= endYear; year += 1) {
    years.push(year);
  }
  return years;
}

function buildComparisonRow<TInstrument extends ComparableInstrumentLike>(
  instrument: TInstrument,
  effectiveMap: ReadonlyMap<number, InstrumentAnnualCellDto> | undefined,
  years: readonly number[],
  summaryTargetYears: readonly number[],
): ComparisonRowResult<TInstrument> {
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
    base100ByYear: ReturnMath.calculateBase100ByYear(years, returnBpsByYear),
    summary: calculateSummary(summaryPoints),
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
  const indexed = indexReturnsByInstrument(
    sortedInstruments,
    params.annualReturns,
    params.monthlyReturns ?? [],
  );
  const { effectiveCellsByInstrument, availableMinYear, availableMaxYear } =
    resolveEffectiveCellsByInstrument(sortedInstruments, indexed);

  const years = buildComparisonYearRange(
    availableMinYear,
    availableMaxYear,
    fromYear,
    toYear,
  );

  const commonYears: number[] =
    sortedInstruments.length === 0
      ? []
      : years.filter((year) =>
          sortedInstruments.every((instrument) =>
            effectiveCellsByInstrument.get(instrument.id)?.has(year),
          ),
        );

  const summaryTargetYears = onlyCommonYears ? commonYears : years;
  const rows = sortedInstruments.map((instrument) =>
    buildComparisonRow(
      instrument,
      effectiveCellsByInstrument.get(instrument.id),
      years,
      summaryTargetYears,
    ),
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

  const availableYears = [...allYearsSet].sort((a, b) => b - a);
  const monthlyYearsDesc = [...monthlyYearsSet].sort((a, b) => b - a);
  const selectedYear =
    params.selectedYear ?? monthlyYearsDesc[0] ?? availableYears[0] ?? null;

  const yearRows: InstrumentDetailYearRowDto[] = availableYears.map((year) => {
    const resolved = resolveYearRule2B(year, annualByYear.get(year), monthlyByYm);
    return {
      year: resolved.year,
      months: resolved.months,
      explicitAnnualReturnBps: resolved.explicitAnnualReturnBps,
      explicitAnnualSource: resolved.explicitAnnualSource,
      effectiveAnnualReturnBps: resolved.returnBps,
      annualOrigin: resolved.origin,
      monthsWithReturnCount: resolved.monthsWithReturnCount,
    };
  });

  const summaryPointsAsc: SummaryDataPoint[] = [];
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
