import { ValidationError } from "@/domain/errors/DomainError";
import { MSCI_WORLD_BENCHMARK_KEY } from "@/domain/services/DefaultBenchmarkSeed";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BackupFileV5Dto } from "@/shared/contracts/backup.contract";
import { YAHOO_TICKER_REGEX } from "@/shared/contracts/common.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";

export const MIN_ANALYSIS_YEAR = 1900;
export const MAX_ANALYSIS_YEAR = 2100;
export const MIN_RETURN_BPS = -10_000;
export const MAX_RETURN_BPS = 1_000_000;
export const MIN_TER_BPS = 0;
export const MAX_TER_BPS = 10_000;
export const MAX_LINK_LABEL_LENGTH = 60;

export function validateReturnBpsField(
  errors: string[],
  context: string,
  bps: number,
): void {
  if (
    !Number.isSafeInteger(bps) ||
    bps < MIN_RETURN_BPS ||
    bps > MAX_RETURN_BPS
  ) {
    errors.push(
      `${context}: la rentabilidad en puntos básicos (${String(bps)}) debe ser un entero entre ${MIN_RETURN_BPS} y ${MAX_RETURN_BPS}.`,
    );
  }
}

export function validateMoneyField(
  errors: string[],
  context: string,
  cents: number,
  constraint: "any" | "non_negative" | "positive",
): void {
  try {
    const money = Money.fromCents(cents);
    if (constraint === "non_negative" && money.isNegative()) {
      errors.push(`${context}: el importe no puede ser negativo.`);
    } else if (constraint === "positive" && !money.isPositive()) {
      errors.push(`${context}: el importe debe ser mayor que 0,00 €.`);
    }
  } catch (err) {
    if (err instanceof ValidationError) {
      errors.push(`${context}: ${err.message}`);
      return;
    }
    throw err;
  }
}

export function validateYearMonthField(
  errors: string[],
  context: string,
  raw: string,
): YearMonth | null {
  try {
    return YearMonth.parse(raw);
  } catch (err) {
    if (err instanceof ValidationError) {
      errors.push(`${context}: ${err.message}`);
      return null;
    }
    throw err;
  }
}

export function validateNonBlankText(
  errors: string[],
  context: string,
  value: string,
): void {
  if (value.trim().length === 0) {
    errors.push(`${context}: no puede estar vacío ni contener solo espacios.`);
  }
}

export function validateYahooTickerField(
  errors: string[],
  context: string,
  raw: string | null,
): void {
  if (raw === null) {
    return;
  }
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 24 ||
    trimmed !== raw ||
    !YAHOO_TICKER_REGEX.test(trimmed.toUpperCase())
  ) {
    errors.push(
      `${context}: el ticker de Yahoo Finance ("${raw}") no tiene un formato válido.`,
    );
  }
}

export interface BenchmarkKeyEntry {
  readonly id: string;
  readonly benchmarkKey: string | null;
  readonly isBenchmark: boolean;
}

export interface BenchmarkKeyLabels {
  readonly entityLabel: string;
  readonly duplicateKeyPrefix: string;
}

export function validateBenchmarkKeyConsistency(
  errors: string[],
  entry: BenchmarkKeyEntry,
  benchmarkKeys: Set<string>,
  labels: BenchmarkKeyLabels,
): void {
  if (entry.benchmarkKey === null) {
    if (entry.isBenchmark) {
      errors.push(
        `${labels.entityLabel} "${entry.id}": un índice con isBenchmark=true requiere un benchmarkKey válido.`,
      );
    }
    return;
  }

  const normalizedKey = entry.benchmarkKey.trim();
  if (normalizedKey.length === 0) {
    errors.push(
      `${labels.entityLabel} "${entry.id}" (benchmarkKey): no puede contener solo espacios.`,
    );
    return;
  }

  if (benchmarkKeys.has(normalizedKey)) {
    errors.push(
      `${labels.duplicateKeyPrefix} "${normalizedKey}" en el instrumento "${entry.id}".`,
    );
  } else {
    benchmarkKeys.add(normalizedKey);
  }

  if (normalizedKey === MSCI_WORLD_BENCHMARK_KEY && !entry.isBenchmark) {
    errors.push(
      `${labels.entityLabel} "${entry.id}": el índice de referencia "${normalizedKey}" debe tener isBenchmark=true.`,
    );
  }
}

export interface AnnualReturnRow {
  readonly id: string;
  readonly instrumentId: string;
  readonly year: number;
  readonly returnBps: number;
}

export function validateAnnualReturnsCollection(
  errors: string[],
  rows: readonly AnnualReturnRow[],
  validInstrumentIds: ReadonlySet<string>,
  label: string,
): void {
  const seenIds = new Set<string>();
  const seenCompositeKeys = new Set<string>();

  for (const annual of rows) {
    if (seenIds.has(annual.id)) {
      errors.push(`${label} duplicada con id "${annual.id}".`);
    } else {
      seenIds.add(annual.id);
    }

    if (!validInstrumentIds.has(annual.instrumentId)) {
      errors.push(
        `${label} "${annual.id}" referencia un instrumento inexistente ("${annual.instrumentId}").`,
      );
    }

    const compositeKey = `${annual.instrumentId}::${String(annual.year)}`;
    if (seenCompositeKeys.has(compositeKey)) {
      errors.push(
        `${label} duplicada para el instrumento "${annual.instrumentId}" en el año ${String(annual.year)}.`,
      );
    } else {
      seenCompositeKeys.add(compositeKey);
    }

    if (
      !Number.isSafeInteger(annual.year) ||
      annual.year < MIN_ANALYSIS_YEAR ||
      annual.year > MAX_ANALYSIS_YEAR
    ) {
      errors.push(
        `${label} "${annual.id}" (year): el año ${String(annual.year)} debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
      );
    }

    validateReturnBpsField(
      errors,
      `${label} "${annual.id}" (returnBps)`,
      annual.returnBps,
    );
  }
}

export interface MonthlyReturnRow {
  readonly id: string;
  readonly instrumentId: string;
  readonly yearMonth: string;
  readonly closePrice: string | null;
  readonly returnBps: number | null;
}

function validateMonthlyReturnPayload(
  errors: string[],
  monthly: MonthlyReturnRow,
  label: string,
): void {
  const parsedMonth = validateYearMonthField(
    errors,
    `${label} "${monthly.id}" (yearMonth)`,
    monthly.yearMonth,
  );
  if (
    parsedMonth !== null &&
    (parsedMonth.year < MIN_ANALYSIS_YEAR ||
      parsedMonth.year > MAX_ANALYSIS_YEAR)
  ) {
    errors.push(
      `${label} "${monthly.id}" (yearMonth): el año ${String(parsedMonth.year)} debe estar entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
    );
  }

  if (monthly.closePrice === null && monthly.returnBps === null) {
    errors.push(
      `${label} "${monthly.id}" (${monthly.yearMonth}): debe incluir al menos closePrice o returnBps.`,
    );
  }

  if (monthly.closePrice !== null) {
    const parsedPrice = ClosePriceTextSchema.safeParse(monthly.closePrice);
    if (!parsedPrice.success) {
      errors.push(
        `${label} "${monthly.id}" (closePrice): precio decimal positivo inválido ("${monthly.closePrice}").`,
      );
    }
  }

  if (monthly.returnBps !== null) {
    validateReturnBpsField(
      errors,
      `${label} "${monthly.id}" (returnBps)`,
      monthly.returnBps,
    );
  }
}

export function validateMonthlyReturnsCollection(
  errors: string[],
  rows: readonly MonthlyReturnRow[],
  validInstrumentIds: ReadonlySet<string>,
  label: string,
): void {
  const seenIds = new Set<string>();
  const seenCompositeKeys = new Set<string>();

  for (const monthly of rows) {
    if (seenIds.has(monthly.id)) {
      errors.push(`${label} duplicada con id "${monthly.id}".`);
    } else {
      seenIds.add(monthly.id);
    }

    if (!validInstrumentIds.has(monthly.instrumentId)) {
      errors.push(
        `${label} "${monthly.id}" referencia un instrumento inexistente ("${monthly.instrumentId}").`,
      );
    }

    const compositeKey = `${monthly.instrumentId}::${monthly.yearMonth}`;
    if (seenCompositeKeys.has(compositeKey)) {
      errors.push(
        `${label} duplicada para el instrumento "${monthly.instrumentId}" en el mes "${monthly.yearMonth}".`,
      );
    } else {
      seenCompositeKeys.add(compositeKey);
    }

    validateMonthlyReturnPayload(errors, monthly, label);
  }
}

export function validateV5YahooTickers(
  errors: string[],
  data: Pick<
    BackupFileV5Dto["data"],
    "vehicles" | "analysisInstruments" | "watchlistInstruments"
  >,
): void {
  for (const vehicle of data.vehicles) {
    validateYahooTickerField(
      errors,
      `Vehículo "${vehicle.id}" (yahooTicker)`,
      vehicle.yahooTicker,
    );
  }
  for (const instrument of data.analysisInstruments) {
    validateYahooTickerField(
      errors,
      `Instrumento "${instrument.id}" (yahooTicker)`,
      instrument.yahooTicker,
    );
  }
  for (const instrument of data.watchlistInstruments) {
    validateYahooTickerField(
      errors,
      `Watchlist "${instrument.id}" (yahooTicker)`,
      instrument.yahooTicker,
    );
  }
}
