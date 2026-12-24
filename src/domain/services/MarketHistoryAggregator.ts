import { ValidationError } from "@/domain/errors/DomainError";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketDailyQuote,
  MarketDailySeries,
  MarketSymbolMeta,
} from "@/domain/ports/MarketDataProvider";
import { ReturnMath } from "@/domain/services/ReturnMath";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import type { ReturnSource } from "@/shared/contracts/enums.contract";
import { ClosePriceTextSchema } from "@/shared/contracts/instruments.contract";
import type {
  YahooRangePreviewRowDto,
  YahooSymbolMetaDto,
} from "@/shared/contracts/market-data.contract";

const MIN_ANALYSIS_YEAR = 1900;
const MAX_ANALYSIS_YEAR = 2100;
const MAX_ANNUAL_RANGE_YEARS = 50;

export interface MarketDateWindow {
  readonly fromDate: string; // ISO YYYY-MM-DD
  readonly toDate: string; // ISO YYYY-MM-DD
}

export interface ExistingMonthlyRecord {
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly source: ReturnSource;
}

export interface ExistingAnnualRecord {
  readonly returnBps: number;
  readonly source: ReturnSource;
}

export interface MonthlyRangePreviewParams {
  readonly series: MarketDailySeries;
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly clock: Clock;
  readonly existingMonthlyByPeriod: ReadonlyMap<string, ExistingMonthlyRecord>;
}

export interface AnnualRangePreviewParams {
  readonly series: MarketDailySeries;
  readonly fromYear: number;
  readonly toYear: number;
  readonly clock: Clock;
  readonly existingAnnualByYear: ReadonlyMap<number, ExistingAnnualRecord>;
}

export interface SingleMonthPreviewParams {
  readonly series: MarketDailySeries;
  readonly yearMonth: string;
  readonly clock: Clock;
  readonly existingMonthlyByPeriod: ReadonlyMap<string, ExistingMonthlyRecord>;
}

export interface MarketRangePreviewResult {
  readonly meta: YahooSymbolMetaDto;
  readonly warnings: string[];
  readonly totalCount: number;
  readonly newCount: number;
  readonly conflictCount: number;
  readonly partialCount: number;
  readonly rows: YahooRangePreviewRowDto[];
}

export interface SingleMonthPreviewResult {
  readonly meta: YahooSymbolMetaDto;
  readonly isPartialPeriod: boolean;
  readonly row: YahooRangePreviewRowDto;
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

function buildSymbolMetaDto(meta: MarketSymbolMeta): YahooSymbolMetaDto {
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

function resolveMonthlyRangeWindow(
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

function resolveAnnualRangeWindow(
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

function resolveSingleMonthWindow(
  yearMonth: string,
  clock: Clock,
): MarketDateWindow {
  return resolveMonthlyRangeWindow(yearMonth, yearMonth, clock);
}

function collectValidQuotesInWindow(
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

function buildWarnings(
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

function buildMonthlyRangePreview(
  params: MonthlyRangePreviewParams,
): MarketRangePreviewResult {
  const window = resolveMonthlyRangeWindow(
    params.fromMonth,
    params.toMonth,
    params.clock,
  );
  const fromYm = YearMonth.parse(params.fromMonth);
  const toYm = YearMonth.parse(params.toMonth);
  const currentYm = params.clock.currentYearMonth();
  const meta = buildSymbolMetaDto(params.series.meta);

  const validQuotes = collectValidQuotesInWindow(params.series.quotes, window);
  const lastQuoteByMonth = new Map<string, MarketDailyQuote>();

  for (const quote of validQuotes) {
    const period = quote.date.slice(0, 7);
    const currentMax = lastQuoteByMonth.get(period);
    if (currentMax === undefined || quote.date > currentMax.date) {
      lastQuoteByMonth.set(period, quote);
    }
  }

  const rows: YahooRangePreviewRowDto[] = [];
  let newCount = 0;
  let conflictCount = 0;
  let partialCount = 0;

  for (const ym of fromYm.rangeTo(toYm)) {
    const period = ym.toString();
    const isPartialPeriod = ym.equals(currentYm);
    const quote = lastQuoteByMonth.get(period);
    const existing = params.existingMonthlyByPeriod.get(period);

    if (isPartialPeriod) {
      partialCount += 1;
    }

    if (quote === undefined) {
      rows.push({
        period,
        lastTradingDate: null,
        closePrice: null,
        returnBps: null,
        isPartialPeriod,
        status: "no_data",
        hasConflict: existing !== undefined,
        existingClosePrice: existing?.closePrice ?? null,
        existingReturnBps: existing?.returnBps ?? null,
        existingSource: existing?.source ?? null,
        defaultSelected: false,
        selectable: false,
        message: "Sin cotizaciones válidas en Yahoo Finance para este mes.",
      });
      continue;
    }

    const prevPeriod = ym.previous().toString();
    const previousClosePrice =
      lastQuoteByMonth.get(prevPeriod)?.closePrice ??
      params.existingMonthlyByPeriod.get(prevPeriod)?.closePrice ??
      null;

    const returnBps =
      previousClosePrice !== null
        ? ReturnMath.deriveReturnBpsFromPrices(
            previousClosePrice,
            quote.closePrice,
          )
        : null;

    const hasConflict = existing !== undefined;
    const status = hasConflict ? "conflict" : "new";
    if (hasConflict) {
      conflictCount += 1;
    } else {
      newCount += 1;
    }

    rows.push({
      period,
      lastTradingDate: quote.date,
      closePrice: quote.closePrice,
      returnBps,
      isPartialPeriod,
      status,
      hasConflict,
      existingClosePrice: existing?.closePrice ?? null,
      existingReturnBps: existing?.returnBps ?? null,
      existingSource: existing?.source ?? null,
      defaultSelected: !hasConflict && !meta.isNonEurCurrency,
      selectable: true,
      message: isPartialPeriod ? "Mes en curso (datos parciales)." : null,
    });
  }

  return {
    meta,
    warnings: buildWarnings(meta, conflictCount, partialCount, "monthly"),
    totalCount: rows.length,
    newCount,
    conflictCount,
    partialCount,
    rows,
  };
}

function buildAnnualRangePreview(
  params: AnnualRangePreviewParams,
): MarketRangePreviewResult {
  const window = resolveAnnualRangeWindow(
    params.fromYear,
    params.toYear,
    params.clock,
  );
  const currentYear = params.clock.currentYearMonth().year;
  const meta = buildSymbolMetaDto(params.series.meta);

  const validQuotes = collectValidQuotesInWindow(params.series.quotes, window);
  const lastQuoteByYear = new Map<number, MarketDailyQuote>();

  for (const quote of validQuotes) {
    const year = Number.parseInt(quote.date.slice(0, 4), 10);
    const currentMax = lastQuoteByYear.get(year);
    if (currentMax === undefined || quote.date > currentMax.date) {
      lastQuoteByYear.set(year, quote);
    }
  }

  const rows: YahooRangePreviewRowDto[] = [];
  let newCount = 0;
  let conflictCount = 0;
  let partialCount = 0;

  for (let year = params.fromYear; year <= params.toYear; year += 1) {
    const period = String(year);
    const isPartialPeriod = year === currentYear;
    const currentQuote = lastQuoteByYear.get(year);
    const prevQuote = lastQuoteByYear.get(year - 1);
    const existing = params.existingAnnualByYear.get(year);

    if (isPartialPeriod) {
      partialCount += 1;
    }

    if (currentQuote === undefined || prevQuote === undefined) {
      rows.push({
        period,
        lastTradingDate: currentQuote?.date ?? null,
        closePrice: currentQuote?.closePrice ?? null,
        returnBps: null,
        isPartialPeriod,
        status: "no_data",
        hasConflict: existing !== undefined,
        existingClosePrice: null,
        existingReturnBps: existing?.returnBps ?? null,
        existingSource: existing?.source ?? null,
        defaultSelected: false,
        selectable: false,
        message:
          currentQuote === undefined
            ? "Sin cotizaciones válidas en Yahoo Finance para este año."
            : "Sin cierre del año anterior para calcular la rentabilidad anual completa.",
      });
      continue;
    }

    const returnBps = ReturnMath.deriveReturnBpsFromPrices(
      prevQuote.closePrice,
      currentQuote.closePrice,
    );

    if (returnBps === null) {
      rows.push({
        period,
        lastTradingDate: currentQuote.date,
        closePrice: currentQuote.closePrice,
        returnBps: null,
        isPartialPeriod,
        status: "no_data",
        hasConflict: existing !== undefined,
        existingClosePrice: null,
        existingReturnBps: existing?.returnBps ?? null,
        existingSource: existing?.source ?? null,
        defaultSelected: false,
        selectable: false,
        message: "Rentabilidad anual fuera del rango permitido.",
      });
      continue;
    }

    const hasConflict = existing !== undefined;
    const status = hasConflict ? "conflict" : "new";
    if (hasConflict) {
      conflictCount += 1;
    } else {
      newCount += 1;
    }

    rows.push({
      period,
      lastTradingDate: currentQuote.date,
      closePrice: currentQuote.closePrice,
      returnBps,
      isPartialPeriod,
      status,
      hasConflict,
      existingClosePrice: null,
      existingReturnBps: existing?.returnBps ?? null,
      existingSource: existing?.source ?? null,
      defaultSelected:
        !hasConflict && !meta.isNonEurCurrency && !isPartialPeriod,
      selectable: true,
      message: isPartialPeriod ? "Año en curso (YTD)." : null,
    });
  }

  return {
    meta,
    warnings: buildWarnings(meta, conflictCount, partialCount, "annual"),
    totalCount: rows.length,
    newCount,
    conflictCount,
    partialCount,
    rows,
  };
}

function buildSingleMonthPreview(
  params: SingleMonthPreviewParams,
): SingleMonthPreviewResult {
  const preview = buildMonthlyRangePreview({
    series: params.series,
    fromMonth: params.yearMonth,
    toMonth: params.yearMonth,
    clock: params.clock,
    existingMonthlyByPeriod: params.existingMonthlyByPeriod,
  });

  const row = preview.rows[0];
  if (row === undefined) {
    throw new ValidationError("No se pudo construir la fila del mes solicitado.", {
      yearMonth: params.yearMonth,
    });
  }

  return {
    meta: preview.meta,
    isPartialPeriod: row.isPartialPeriod,
    row,
  };
}

export const MarketHistoryAggregator = {
  resolveMonthlyRangeWindow,
  resolveAnnualRangeWindow,
  resolveSingleMonthWindow,
  buildSymbolMetaDto,
  buildMonthlyRangePreview,
  buildAnnualRangePreview,
  buildSingleMonthPreview,
} as const;
