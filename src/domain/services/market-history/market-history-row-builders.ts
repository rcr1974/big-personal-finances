import type { MarketDailyQuote } from "@/domain/ports/MarketDataProvider";
import { ReturnMath } from "@/domain/services/ReturnMath";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { ReturnSource } from "@/shared/contracts/enums.contract";
import type {
  YahooRangePreviewRowDto,
  YahooSymbolMetaDto,
} from "@/shared/contracts/market-data.contract";
import { buildWarnings } from "./market-history-windows";

export interface ExistingMonthlyRecord {
  readonly closePrice: string | null;
  readonly returnBps: number | null;
  readonly source: ReturnSource;
}

export interface ExistingAnnualRecord {
  readonly returnBps: number;
  readonly source: ReturnSource;
}

export function indexLastQuoteByMonth(
  quotes: readonly MarketDailyQuote[],
): Map<string, MarketDailyQuote> {
  const lastQuoteByMonth = new Map<string, MarketDailyQuote>();
  for (const quote of quotes) {
    const period = quote.date.slice(0, 7);
    const currentMax = lastQuoteByMonth.get(period);
    if (currentMax === undefined || quote.date > currentMax.date) {
      lastQuoteByMonth.set(period, quote);
    }
  }
  return lastQuoteByMonth;
}

export function indexLastQuoteByYear(
  quotes: readonly MarketDailyQuote[],
): Map<number, MarketDailyQuote> {
  const lastQuoteByYear = new Map<number, MarketDailyQuote>();
  for (const quote of quotes) {
    const year = Number.parseInt(quote.date.slice(0, 4), 10);
    const currentMax = lastQuoteByYear.get(year);
    if (currentMax === undefined || quote.date > currentMax.date) {
      lastQuoteByYear.set(year, quote);
    }
  }
  return lastQuoteByYear;
}

function extractExistingMonthlyFields(
  existing: ExistingMonthlyRecord | undefined,
): {
  readonly hasConflict: boolean;
  readonly existingClosePrice: string | null;
  readonly existingReturnBps: number | null;
  readonly existingSource: ReturnSource | null;
} {
  return {
    hasConflict: existing !== undefined,
    existingClosePrice: existing?.closePrice ?? null,
    existingReturnBps: existing?.returnBps ?? null,
    existingSource: existing?.source ?? null,
  };
}

function resolvePreviousMonthClosePrice(
  ym: YearMonth,
  lastQuoteByMonth: ReadonlyMap<string, MarketDailyQuote>,
  existingMonthlyByPeriod: ReadonlyMap<string, ExistingMonthlyRecord>,
): string | null {
  const prevPeriod = ym.previous().toString();
  return (
    lastQuoteByMonth.get(prevPeriod)?.closePrice ??
    existingMonthlyByPeriod.get(prevPeriod)?.closePrice ??
    null
  );
}

export function buildMonthlyPreviewRow(params: {
  readonly ym: YearMonth;
  readonly isPartialPeriod: boolean;
  readonly lastQuoteByMonth: ReadonlyMap<string, MarketDailyQuote>;
  readonly existingMonthlyByPeriod: ReadonlyMap<string, ExistingMonthlyRecord>;
  readonly isNonEurCurrency: boolean;
}): YahooRangePreviewRowDto {
  const {
    ym,
    isPartialPeriod,
    lastQuoteByMonth,
    existingMonthlyByPeriod,
    isNonEurCurrency,
  } = params;
  const period = ym.toString();
  const quote = lastQuoteByMonth.get(period);
  const existingFields = extractExistingMonthlyFields(
    existingMonthlyByPeriod.get(period),
  );

  if (quote === undefined) {
    return {
      period,
      lastTradingDate: null,
      closePrice: null,
      returnBps: null,
      isPartialPeriod,
      status: "no_data",
      ...existingFields,
      defaultSelected: false,
      selectable: false,
      message: "Sin cotizaciones válidas en Yahoo Finance para este mes.",
    };
  }

  const previousClosePrice = resolvePreviousMonthClosePrice(
    ym,
    lastQuoteByMonth,
    existingMonthlyByPeriod,
  );
  const returnBps =
    previousClosePrice !== null
      ? ReturnMath.deriveReturnBpsFromPrices(
          previousClosePrice,
          quote.closePrice,
        )
      : null;

  return {
    period,
    lastTradingDate: quote.date,
    closePrice: quote.closePrice,
    returnBps,
    isPartialPeriod,
    status: existingFields.hasConflict ? "conflict" : "new",
    ...existingFields,
    defaultSelected: !existingFields.hasConflict && !isNonEurCurrency,
    selectable: true,
    message: isPartialPeriod ? "Mes en curso (datos parciales)." : null,
  };
}

function buildAnnualNoDataRow(params: {
  readonly period: string;
  readonly currentQuote: MarketDailyQuote | undefined;
  readonly isPartialPeriod: boolean;
  readonly existing: ExistingAnnualRecord | undefined;
  readonly message: string;
}): YahooRangePreviewRowDto {
  const { period, currentQuote, isPartialPeriod, existing, message } = params;
  return {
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
    message,
  };
}

export function buildAnnualPreviewRow(params: {
  readonly year: number;
  readonly isPartialPeriod: boolean;
  readonly lastQuoteByYear: ReadonlyMap<number, MarketDailyQuote>;
  readonly existingAnnualByYear: ReadonlyMap<number, ExistingAnnualRecord>;
  readonly isNonEurCurrency: boolean;
}): YahooRangePreviewRowDto {
  const {
    year,
    isPartialPeriod,
    lastQuoteByYear,
    existingAnnualByYear,
    isNonEurCurrency,
  } = params;
  const period = String(year);
  const currentQuote = lastQuoteByYear.get(year);
  const prevQuote = lastQuoteByYear.get(year - 1);
  const existing = existingAnnualByYear.get(year);

  if (currentQuote === undefined || prevQuote === undefined) {
    return buildAnnualNoDataRow({
      period,
      currentQuote,
      isPartialPeriod,
      existing,
      message:
        currentQuote === undefined
          ? "Sin cotizaciones válidas en Yahoo Finance para este año."
          : "Sin cierre del año anterior para calcular la rentabilidad anual completa.",
    });
  }

  const returnBps = ReturnMath.deriveReturnBpsFromPrices(
    prevQuote.closePrice,
    currentQuote.closePrice,
  );
  if (returnBps === null) {
    return buildAnnualNoDataRow({
      period,
      currentQuote,
      isPartialPeriod,
      existing,
      message: "Rentabilidad anual fuera del rango permitido.",
    });
  }

  const hasConflict = existing !== undefined;
  return {
    period,
    lastTradingDate: currentQuote.date,
    closePrice: currentQuote.closePrice,
    returnBps,
    isPartialPeriod,
    status: hasConflict ? "conflict" : "new",
    hasConflict,
    existingClosePrice: null,
    existingReturnBps: existing?.returnBps ?? null,
    existingSource: existing?.source ?? null,
    defaultSelected: !hasConflict && !isNonEurCurrency && !isPartialPeriod,
    selectable: true,
    message: isPartialPeriod ? "Año en curso (YTD)." : null,
  };
}

export function summarizeRangePreview(
  meta: YahooSymbolMetaDto,
  rows: YahooRangePreviewRowDto[],
  granularity: "monthly" | "annual",
): {
  readonly meta: YahooSymbolMetaDto;
  readonly warnings: string[];
  readonly totalCount: number;
  readonly newCount: number;
  readonly conflictCount: number;
  readonly partialCount: number;
  readonly rows: YahooRangePreviewRowDto[];
} {
  let newCount = 0;
  let conflictCount = 0;
  let partialCount = 0;

  for (const row of rows) {
    if (row.isPartialPeriod) {
      partialCount += 1;
    }
    if (row.status === "new") {
      newCount += 1;
    } else if (row.status === "conflict") {
      conflictCount += 1;
    }
  }

  return {
    meta,
    warnings: buildWarnings(meta, conflictCount, partialCount, granularity),
    totalCount: rows.length,
    newCount,
    conflictCount,
    partialCount,
    rows,
  };
}
