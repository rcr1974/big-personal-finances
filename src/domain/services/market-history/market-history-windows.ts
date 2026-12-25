import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketDailyQuote,
  MarketSymbolMeta,
} from "@/domain/ports/MarketDataProvider";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import type { YahooSymbolMetaDto } from "@/shared/contracts/market-data.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MAX_ANNUAL_RANGE_YEARS = 50;

export interface MarketDateWindow {
  readonly fromDate: string; // ISO YYYY-MM-DD
  readonly toDate: string; // ISO YYYY-MM-DD
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInCalendarMonth(year: number, month: number): number {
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

function formatYear4(year: number): string {
  return String(year).padStart(4, "0");
}

function formatTwoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

function lastDayOfMonthIso(year: number, month: number): string {
  const day = daysInCalendarMonth(year, month);
  return `${formatYear4(year)}-${formatTwoDigits(month)}-${formatTwoDigits(day)}`;
}

function normalizeOptionalCurrency(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 12).toUpperCase() : null;
}

export function buildSymbolMetaDto(meta: MarketSymbolMeta): YahooSymbolMetaDto {
  const currency = normalizeOptionalCurrency(meta.currency);
  const isNonEurCurrency = currency !== null && currency !== "EUR";
  const trimmedShortName =
    meta.shortName !== null ? meta.shortName.trim() : "";
  const trimmedExchangeName =
    meta.exchangeName !== null ? meta.exchangeName.trim() : "";
  return {
    symbol: meta.symbol.trim().slice(0, 32).toUpperCase(),
    shortName:
      trimmedShortName.length > 0 ? trimmedShortName.slice(0, 120) : null,
    exchangeName:
      trimmedExchangeName.length > 0 ? trimmedExchangeName.slice(0, 40) : null,
    currency,
    isNonEurCurrency,
  };
}

export function resolveMonthlyRangeWindow(
  fromMonth: string,
  toMonth: string,
  clock: Clock,
): MarketDateWindow {
  const fromYm = YearMonth.parse(fromMonth);
  const toYm = YearMonth.parse(toMonth);

  if (fromYm.isAfter(toYm)) {
    throw new ValidationError(
      "El mes inicial no puede ser posterior al mes final.",
      { fromMonth, toMonth },
    );
  }

  const currentYm = clock.currentYearMonth();
  if (toYm.isAfter(currentYm)) {
    throw new ValidationError(
      "No se pueden consultar meses futuros posteriores al mes actual.",
      { toMonth, currentMonth: currentYm.toString() },
    );
  }

  const lookbackMonth = fromYm.previous();
  const fromDate = `${lookbackMonth.toString()}-01`;
  const toDate = toYm.equals(currentYm)
    ? clock.todayIso()
    : lastDayOfMonthIso(toYm.year, toYm.month);

  return { fromDate, toDate };
}

export function resolveAnnualRangeWindow(
  fromYear: number,
  toYear: number,
  clock: Clock,
): MarketDateWindow {
  if (
    !Number.isSafeInteger(fromYear) ||
    !Number.isSafeInteger(toYear) ||
    fromYear < MIN_ANALYSIS_YEAR ||
    toYear > MAX_ANALYSIS_YEAR
  ) {
    throw new ValidationError(
      `Los años deben estar comprendidos entre ${MIN_ANALYSIS_YEAR} y ${MAX_ANALYSIS_YEAR}.`,
      { fromYear, toYear },
    );
  }

  if (fromYear > toYear) {
    throw new ValidationError(
      "El año inicial no puede ser posterior al año final.",
      { fromYear, toYear },
    );
  }

  if (toYear - fromYear + 1 > MAX_ANNUAL_RANGE_YEARS) {
    throw new ValidationError(
      `El rango máximo por consulta es de ${MAX_ANNUAL_RANGE_YEARS} años.`,
      { fromYear, toYear },
    );
  }

  const currentYear = clock.currentYearMonth().year;
  if (toYear > currentYear) {
    throw new ValidationError(
      "No se pueden consultar años futuros posteriores al año actual.",
      { toYear, currentYear },
    );
  }

  const fromDate = `${formatYear4(fromYear - 1)}-12-01`;
  const toDate =
    toYear === currentYear
      ? clock.todayIso()
      : `${formatYear4(toYear)}-12-31`;

  return { fromDate, toDate };
}

export function resolveSingleMonthWindow(
  yearMonth: string,
  clock: Clock,
): MarketDateWindow {
  return resolveMonthlyRangeWindow(yearMonth, yearMonth, clock);
}

export function collectValidQuotesInWindow(
  quotes: readonly MarketDailyQuote[],
  window: MarketDateWindow,
): MarketDailyQuote[] {
  const valid: MarketDailyQuote[] = [];
  for (const quote of quotes) {
    if (!IsoDateSchema.safeParse(quote.date).success) {
      continue;
    }
    if (!ClosePriceTextSchema.safeParse(quote.closePrice).success) {
      continue;
    }
    if (quote.date < window.fromDate || quote.date > window.toDate) {
      continue;
    }
    valid.push(quote);
  }
  return valid;
}

export function buildWarnings(
  meta: YahooSymbolMetaDto,
  conflictCount: number,
  partialCount: number,
  granularity: "monthly" | "annual",
): string[] {
  const warnings: string[] = [];

  if (meta.isNonEurCurrency && meta.currency !== null) {
    warnings.push(
      `Yahoo Finance devuelve cotizaciones en ${meta.currency} (distinta de EUR). No se realiza conversión automática de divisa.`,
    );
  }

  if (conflictCount > 0) {
    warnings.push(
      conflictCount === 1
        ? "Hay 1 periodo con datos ya registrados en BD (desmarcado por defecto para proteger los datos existentes)."
        : `Hay ${conflictCount} periodos con datos ya registrados en BD (desmarcados por defecto para proteger los datos existentes).`,
    );
  }

  if (partialCount > 0) {
    warnings.push(
      granularity === "annual"
        ? "El año en curso está todavía abierto (YTD) y aparece desmarcado por defecto."
        : "El mes en curso está todavía abierto (datos parciales).",
    );
  }

  return warnings;
}
