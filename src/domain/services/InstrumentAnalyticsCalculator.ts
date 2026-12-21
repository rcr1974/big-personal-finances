import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import { ValidationError } from "@/domain/errors/DomainError";
import { ReturnMath } from "@/domain/services/ReturnMath";
import type {
  AnalysisInstrumentDto,
  InstrumentAnnualCellDto,
  InstrumentComparisonResponseDto,
  InstrumentComparisonRowDto,
  InstrumentComparisonSummaryDto,
} from "@/shared/contracts/instruments.contract";

export interface BuildInstrumentComparisonParams {
  readonly instruments: readonly AnalysisInstrumentDto[];
  readonly annualReturns: readonly InstrumentAnnualReturn[];
  readonly fromYear?: number | undefined;
  readonly toYear?: number | undefined;
  readonly onlyCommonYears?: boolean | undefined;
}

interface SummaryDataPoint {
  readonly year: number;
  readonly returnBps: number;
}

function sortInstrumentDtos(
  instruments: readonly AnalysisInstrumentDto[],
): AnalysisInstrumentDto[] {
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
    cagrBps: ReturnMath.calculateCagrBps(returnsBps),
    bestYear,
    worstYear,
    positiveYearsRatio: positiveCount / count,
  };
}

function buildComparison(
  params: BuildInstrumentComparisonParams,
): InstrumentComparisonResponseDto {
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

  const returnsByInstrument = new Map<
    string,
    Map<number, InstrumentAnnualReturn>
  >();
  for (const instrument of sortedInstruments) {
    returnsByInstrument.set(instrument.id, new Map());
  }

  let availableMinYear: number | null = null;
  let availableMaxYear: number | null = null;

  for (const entry of params.annualReturns) {
    if (!instrumentIds.has(entry.instrumentId)) {
      continue;
    }
    const instrumentMap = returnsByInstrument.get(entry.instrumentId);
    if (instrumentMap !== undefined) {
      instrumentMap.set(entry.year, entry);
    }
    if (availableMinYear === null || entry.year < availableMinYear) {
      availableMinYear = entry.year;
    }
    if (availableMaxYear === null || entry.year > availableMaxYear) {
      availableMaxYear = entry.year;
    }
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
            returnsByInstrument.get(instrument.id)?.has(year),
          ),
        );

  const summaryTargetYears = onlyCommonYears ? commonYears : years;

  const rows: InstrumentComparisonRowDto[] = sortedInstruments.map(
    (instrument) => {
      const instrumentMap = returnsByInstrument.get(instrument.id);
      const cellsByYear: Record<string, InstrumentAnnualCellDto> = {};
      const returnBpsByYear = new Map<number, number | null>();

      for (const year of years) {
        const entry = instrumentMap?.get(year);
        if (entry !== undefined) {
          cellsByYear[String(year)] = {
            year,
            returnBps: entry.returnBps,
            origin: "explicit",
            source: entry.source,
          };
          returnBpsByYear.set(year, entry.returnBps);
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
        const entry = instrumentMap?.get(year);
        if (entry !== undefined) {
          summaryPoints.push({ year, returnBps: entry.returnBps });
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

export const InstrumentAnalyticsCalculator = {
  buildComparison,
} as const;
