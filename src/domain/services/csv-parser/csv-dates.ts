import { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  CsvDetectedFormat,
  CsvGranularity,
} from "@/shared/contracts/enums.contract";
import {
  ANNUAL_DATE_HEADERS,
  stripDiacritics,
  type HeaderColumns,
} from "./csv-headers";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;

const MONTH_NAME_TO_NUMBER: ReadonlyMap<string, number> = new Map([
  // Español
  ["ene", 1],
  ["enero", 1],
  ["feb", 2],
  ["febrero", 2],
  ["mar", 3],
  ["marzo", 3],
  ["abr", 4],
  ["abril", 4],
  ["may", 5],
  ["mayo", 5],
  ["jun", 6],
  ["junio", 6],
  ["jul", 7],
  ["julio", 7],
  ["ago", 8],
  ["agosto", 8],
  ["sep", 9],
  ["sept", 9],
  ["septiembre", 9],
  ["set", 9],
  ["setiembre", 9],
  ["oct", 10],
  ["octubre", 10],
  ["nov", 11],
  ["noviembre", 11],
  ["dic", 12],
  ["diciembre", 12],
  // Inglés
  ["jan", 1],
  ["january", 1],
  ["february", 2],
  ["march", 3],
  ["apr", 4],
  ["april", 4],
  ["june", 6],
  ["july", 7],
  ["aug", 8],
  ["august", 8],
  ["september", 9],
  ["october", 10],
  ["november", 11],
  ["dec", 12],
  ["december", 12],
]);

export interface ParsedMonthlyDate {
  readonly yearMonth: string;
  readonly isMonthNameFormat: boolean;
}

interface SampleDateMatchCounts {
  readonly annualDateMatches: number;
  readonly monthlyDateMatches: number;
  readonly monthNameMatches: number;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

function isValidAnalysisYear(year: number): boolean {
  return (
    Number.isSafeInteger(year) &&
    year >= MIN_ANALYSIS_YEAR &&
    year <= MAX_ANALYSIS_YEAR
  );
}

export function parseAnnualPeriod(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return null;
  }
  const year = Number.parseInt(trimmed, 10);
  return isValidAnalysisYear(year) ? String(year) : null;
}

function tryParseIsoYearMonth(trimmed: string): ParsedMonthlyDate | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(trimmed);
  if (match?.[1] === undefined || match[2] === undefined) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  if (!isValidAnalysisYear(year)) {
    return null;
  }
  return {
    yearMonth: YearMonth.of(year, month).toString(),
    isMonthNameFormat: false,
  };
}

function tryParseIsoDate(trimmed: string): ParsedMonthlyDate | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(trimmed);
  if (
    match?.[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return null;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  if (!isValidAnalysisYear(year) || day > daysInMonth(year, month)) {
    return null;
  }
  return {
    yearMonth: YearMonth.of(year, month).toString(),
    isMonthNameFormat: false,
  };
}

function tryParseMonthYear(trimmed: string): ParsedMonthlyDate | null {
  const match = /^(0?[1-9]|1[0-2])[/.-](\d{4})$/.exec(trimmed);
  if (match?.[1] === undefined || match[2] === undefined) {
    return null;
  }
  const month = Number.parseInt(match[1], 10);
  const year = Number.parseInt(match[2], 10);
  if (!isValidAnalysisYear(year)) {
    return null;
  }
  return {
    yearMonth: YearMonth.of(year, month).toString(),
    isMonthNameFormat: false,
  };
}

function tryParseDayMonthYear(trimmed: string): ParsedMonthlyDate | null {
  const match =
    /^(0?[1-9]|[12]\d|3[01])[./](0?[1-9]|1[0-2])[./](\d{4})$/.exec(trimmed);
  if (
    match?.[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return null;
  }
  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);
  if (!isValidAnalysisYear(year) || day > daysInMonth(year, month)) {
    return null;
  }
  return {
    yearMonth: YearMonth.of(year, month).toString(),
    isMonthNameFormat: false,
  };
}

function tryParseTextMonthYear(trimmed: string): ParsedMonthlyDate | null {
  const normalized = stripDiacritics(trimmed).toLowerCase();
  const match = /^([a-z]+)\.?(?:\s*[-/]\s*|\s+)(\d{4})$/.exec(normalized);
  if (match?.[1] === undefined || match[2] === undefined) {
    return null;
  }
  const month = MONTH_NAME_TO_NUMBER.get(match[1]);
  const year = Number.parseInt(match[2], 10);
  if (month === undefined || !isValidAnalysisYear(year)) {
    return null;
  }
  return {
    yearMonth: YearMonth.of(year, month).toString(),
    isMonthNameFormat: true,
  };
}

export function parseMonthlyPeriod(raw: string): ParsedMonthlyDate | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 32) {
    return null;
  }

  return (
    tryParseIsoYearMonth(trimmed) ??
    tryParseIsoDate(trimmed) ??
    tryParseMonthYear(trimmed) ??
    tryParseDayMonthYear(trimmed) ??
    tryParseTextMonthYear(trimmed)
  );
}

function countSampleDateMatches(
  sampleDateValues: readonly string[],
): SampleDateMatchCounts {
  let annualDateMatches = 0;
  let monthlyDateMatches = 0;
  let monthNameMatches = 0;

  for (const sample of sampleDateValues) {
    if (parseAnnualPeriod(sample) !== null) {
      annualDateMatches += 1;
    }
    const monthly = parseMonthlyPeriod(sample);
    if (monthly !== null) {
      monthlyDateMatches += 1;
      if (monthly.isMonthNameFormat) {
        monthNameMatches += 1;
      }
    }
  }

  return { annualDateMatches, monthlyDateMatches, monthNameMatches };
}

function isInvestingMonthlyStyle(
  columns: HeaderColumns,
  monthNameMatches: number,
): boolean {
  if (columns.hasAdjustedPrice || columns.returnIndex === null) {
    return false;
  }
  return (
    columns.hasInvestingColumns ||
    (monthNameMatches > 0 && columns.priceIndex !== null)
  );
}

function shouldAutoDetectAnnual(
  columns: HeaderColumns,
  counts: SampleDateMatchCounts,
): boolean {
  const onlyAnnualMatches =
    counts.annualDateMatches > 0 && counts.monthlyDateMatches === 0;
  if (
    columns.priceIndex === null &&
    (ANNUAL_DATE_HEADERS.has(columns.dateHeaderNormalized) || onlyAnnualMatches)
  ) {
    return true;
  }
  return onlyAnnualMatches && columns.returnIndex !== null;
}

export function detectGranularityAndFormat(
  requestedGranularity: CsvGranularity,
  columns: HeaderColumns,
  sampleDateValues: readonly string[],
): {
  readonly detectedGranularity: "annual" | "monthly";
  readonly detectedFormat: CsvDetectedFormat;
} {
  const counts = countSampleDateMatches(sampleDateValues);
  const monthlyFormat: CsvDetectedFormat = isInvestingMonthlyStyle(
    columns,
    counts.monthNameMatches,
  )
    ? "investing_monthly"
    : "generic_monthly";

  if (requestedGranularity === "annual") {
    return { detectedGranularity: "annual", detectedFormat: "annual" };
  }

  if (requestedGranularity === "monthly") {
    return { detectedGranularity: "monthly", detectedFormat: monthlyFormat };
  }

  if (shouldAutoDetectAnnual(columns, counts)) {
    return { detectedGranularity: "annual", detectedFormat: "annual" };
  }

  return { detectedGranularity: "monthly", detectedFormat: monthlyFormat };
}
