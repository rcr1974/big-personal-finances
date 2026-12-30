import {
  createMarketFundMonthlyQuote,
  type MarketFundMonthlyQuote,
} from "@/domain/entities/MarketFundMonthlyQuote";
import {
  createMarketFundSheet,
  type MarketFundSheet,
} from "@/domain/entities/MarketFundSheet";
import type { Clock } from "@/domain/ports/Clock";
import type {
  MarketDailySeries,
  MarketFullHistoryOutput,
  MarketFundExtendedSummaryData,
  MarketInstrumentSummary,
} from "@/domain/ports/MarketDataProvider";
import {
  resolveYearRule2B,
  type MonthlyReturnLike,
} from "@/domain/services/instrument-analytics/rule-2b";
import { MarketHistoryAggregator } from "@/domain/services/MarketHistoryAggregator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import {
  ClosePriceTextSchema,
  type InstrumentDetailYearRowDto,
} from "@/shared/contracts/instruments.contract";
import {
  MAX_MARKET_FUND_MONTHLY_QUOTES,
  type MarketFundCoverageSummaryDto,
} from "@/shared/contracts/market-fund-sheet.contract";

export interface BuildMonthlyQuotesParams {
  readonly userId: string;
  readonly yahooTicker: string;
  readonly series: MarketDailySeries;
  readonly clock: Clock;
  readonly nowIso?: string | undefined;
  readonly idFactory?: (() => string) | undefined;
}

export interface BuildMarketFundSheetParams {
  readonly id: string;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly existing: MarketFundSheet | null;
  readonly summary: MarketInstrumentSummary | null;
  readonly history: MarketFullHistoryOutput | null;
  readonly monthlyQuotes: readonly MarketFundMonthlyQuote[];
  readonly nowIso: string;
}

export interface BuildSyncStatusSheetParams {
  readonly existing: MarketFundSheet | null;
  readonly id: string;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly nowIso: string;
}

export interface BuildErrorStatusSheetParams extends BuildSyncStatusSheetParams {
  readonly syncError: string;
}

const EMPTY_EXTENDED_DATA: MarketFundExtendedSummaryData = {
  exchangeName: null,
  legalType: null,
  fundInceptionDate: null,
  categoryTerBps: null,
  annualHoldingsTurnoverBps: null,
  managerName: null,
  managerStartDate: null,
  morningstarOverallRating: null,
  morningstarReturnRating: null,
  morningstarRiskRating: null,
  lastPriceText: null,
  lastPriceDate: null,
  fiftyTwoWeekLowText: null,
  fiftyTwoWeekHighText: null,
  fiftyDayAvgText: null,
  twoHundredDayAvgText: null,
  averageVolume: null,
  trailingReturns: null,
  performanceOverview: null,
  riskStats: [],
  equityMetrics: null,
  bondMetrics: null,
  quarterlyReturns: [],
};

function findValidMonthBounds(
  series: MarketDailySeries,
  todayIso: string,
): { readonly fromMonth: string; readonly toMonth: string } | null {
  let minMonth: string | null = null;
  let maxMonth: string | null = null;

  for (const quote of series.quotes) {
    if (
      quote.date > todayIso ||
      !IsoDateSchema.safeParse(quote.date).success ||
      !ClosePriceTextSchema.safeParse(quote.closePrice).success
    ) {
      continue;
    }
    const ym = quote.date.slice(0, 7);
    if (minMonth === null || ym < minMonth) {
      minMonth = ym;
    }
    if (maxMonth === null || ym > maxMonth) {
      maxMonth = ym;
    }
  }

  return minMonth !== null && maxMonth !== null
    ? { fromMonth: minMonth, toMonth: maxMonth }
    : null;
}

function buildMonthlyQuotes(
  params: BuildMonthlyQuotesParams,
): MarketFundMonthlyQuote[] {
  const yahooTicker = YahooTickerSchema.parse(params.yahooTicker);
  const nowIso = params.nowIso ?? params.clock.nowIso();
  const idFactory = params.idFactory ?? (() => crypto.randomUUID());

  const bounds = findValidMonthBounds(params.series, params.clock.todayIso());
  if (bounds === null) {
    return [];
  }

  const preview = MarketHistoryAggregator.buildMonthlyRangePreview({
    series: params.series,
    fromMonth: bounds.fromMonth,
    toMonth: bounds.toMonth,
    clock: params.clock,
    existingMonthlyByPeriod: new Map(),
  });

  const populatedRows = preview.rows.filter(
    (row) =>
      row.status !== "no_data" &&
      row.lastTradingDate !== null &&
      row.closePrice !== null,
  );

  const boundedRows =
    populatedRows.length > MAX_MARKET_FUND_MONTHLY_QUOTES
      ? populatedRows.slice(-MAX_MARKET_FUND_MONTHLY_QUOTES)
      : populatedRows;

  return boundedRows.map((row) =>
    createMarketFundMonthlyQuote({
      id: idFactory(),
      userId: params.userId,
      yahooTicker,
      yearMonth: row.period,
      lastTradingDate: row.lastTradingDate as string,
      closePrice: row.closePrice as string,
      returnBps: row.returnBps,
      isPartialMonth: row.isPartialPeriod,
      updatedAt: nowIso,
    }),
  );
}

function firstNonNull<T>(...values: readonly (T | null | undefined)[]): T | null {
  for (const value of values) {
    if (value !== null && value !== undefined) {
      return value;
    }
  }
  return null;
}

function buildSheetFromSummary(params: {
  readonly summary: MarketInstrumentSummary;
  readonly history: MarketFullHistoryOutput | null;
  readonly latestQuote: MarketFundMonthlyQuote | null;
  readonly existing: MarketFundSheet | null;
}) {
  const { summary, history, latestQuote, existing } = params;
  const ext = summary.marketSheet ?? EMPTY_EXTENDED_DATA;
  const meta = history?.meta ?? null;
  const fallbackPrice = history === null ? existing?.lastPriceText : null;
  const fallbackDate = history === null ? existing?.lastPriceDate : null;

  return {
    ...ext,
    shortName: firstNonNull(summary.profile.shortName, meta?.shortName),
    currency: firstNonNull(summary.profile.currency, meta?.currency),
    exchangeName: firstNonNull(ext.exchangeName, meta?.exchangeName),
    assetManager: summary.profile.assetManager,
    category: summary.profile.category,
    terBps: summary.profile.terBps,
    aumMillions: summary.profile.aumMillions,
    aumCurrency: summary.profile.aumCurrency,
    dividendYieldBps: summary.profile.dividendYieldBps,
    description: summary.profile.description,
    lastPriceText: firstNonNull(
      ext.lastPriceText,
      latestQuote?.closePrice,
      fallbackPrice,
    ),
    lastPriceDate: firstNonNull(
      ext.lastPriceDate,
      latestQuote?.lastTradingDate,
      fallbackDate,
    ),
  };
}

function buildSheetPreservingExistingSummary(params: {
  readonly existing: MarketFundSheet | null;
  readonly history: MarketFullHistoryOutput | null;
  readonly latestQuote: MarketFundMonthlyQuote | null;
}) {
  const { existing, history, latestQuote } = params;
  const meta = history?.meta ?? null;
  const base = existing ?? EMPTY_EXTENDED_DATA;

  return {
    ...base,
    shortName: firstNonNull(existing?.shortName, meta?.shortName),
    currency: firstNonNull(existing?.currency, meta?.currency),
    exchangeName: firstNonNull(existing?.exchangeName, meta?.exchangeName),
    lastPriceText: firstNonNull(latestQuote?.closePrice, existing?.lastPriceText),
    lastPriceDate: firstNonNull(
      latestQuote?.lastTradingDate,
      existing?.lastPriceDate,
    ),
  };
}

function buildSheet(params: BuildMarketFundSheetParams): MarketFundSheet {
  const latestQuote =
    params.monthlyQuotes[params.monthlyQuotes.length - 1] ?? null;

  const fields =
    params.summary !== null
      ? buildSheetFromSummary({
          summary: params.summary,
          history: params.history,
          latestQuote,
          existing: params.existing,
        })
      : buildSheetPreservingExistingSummary({
          existing: params.existing,
          history: params.history,
          latestQuote,
        });

  return createMarketFundSheet({
    ...fields,
    id: params.id,
    userId: params.userId,
    yahooTicker: params.yahooTicker,
    syncStatus: "ready",
    syncError: null,
    fetchedAt: params.nowIso,
    updatedAt: params.nowIso,
  });
}

function buildSyncingSheet(params: BuildSyncStatusSheetParams): MarketFundSheet {
  if (params.existing !== null) {
    return createMarketFundSheet({
      ...params.existing,
      syncStatus: "syncing",
      syncError: null,
      updatedAt: params.nowIso,
    });
  }
  return createMarketFundSheet({
    id: params.id,
    userId: params.userId,
    yahooTicker: params.yahooTicker,
    syncStatus: "syncing",
    syncError: null,
    fetchedAt: null,
    updatedAt: params.nowIso,
  });
}

function buildErrorSheet(params: BuildErrorStatusSheetParams): MarketFundSheet {
  const sanitizedError = params.syncError.trim().slice(0, 300);
  const syncError = sanitizedError.length > 0 ? sanitizedError : null;
  if (params.existing !== null) {
    return createMarketFundSheet({
      ...params.existing,
      syncStatus: "error",
      syncError,
      updatedAt: params.nowIso,
    });
  }
  return createMarketFundSheet({
    id: params.id,
    userId: params.userId,
    yahooTicker: params.yahooTicker,
    syncStatus: "error",
    syncError,
    fetchedAt: null,
    updatedAt: params.nowIso,
  });
}

function buildYearRows(
  yahooTicker: string,
  monthlyQuotes: readonly MarketFundMonthlyQuote[],
): InstrumentDetailYearRowDto[] {
  const monthlyByYm = new Map<string, MonthlyReturnLike>();
  const yearsSet = new Set<number>();

  for (const quote of monthlyQuotes) {
    monthlyByYm.set(quote.yearMonth, {
      instrumentId: yahooTicker,
      yearMonth: quote.yearMonth,
      closePrice: quote.closePrice,
      returnBps: quote.returnBps,
      source: "yahoo_finance",
    });
    yearsSet.add(YearMonth.parse(quote.yearMonth).year);
  }

  const yearsDesc = [...yearsSet].sort((a, b) => b - a);
  return yearsDesc.map((year) => {
    const resolved = resolveYearRule2B(year, undefined, monthlyByYm);
    return {
      year: resolved.year,
      months: resolved.months,
      explicitAnnualReturnBps: null,
      explicitAnnualSource: null,
      effectiveAnnualReturnBps: resolved.returnBps,
      annualOrigin: resolved.origin,
      monthsWithReturnCount: resolved.monthsWithReturnCount,
    };
  });
}

function buildCoverageSummary(
  sheet: MarketFundSheet | null,
  monthlyQuotes: readonly MarketFundMonthlyQuote[],
  yearRows: readonly InstrumentDetailYearRowDto[],
): MarketFundCoverageSummaryDto {
  let firstYearMonth: string | null = null;
  let lastYearMonth: string | null = null;

  for (const quote of monthlyQuotes) {
    if (firstYearMonth === null || quote.yearMonth < firstYearMonth) {
      firstYearMonth = quote.yearMonth;
    }
    if (lastYearMonth === null || quote.yearMonth > lastYearMonth) {
      lastYearMonth = quote.yearMonth;
    }
  }

  return {
    monthlyQuotesCount: monthlyQuotes.length,
    firstYearMonth,
    lastYearMonth,
    yearsCount: yearRows.length,
    hasPerformance:
      sheet !== null &&
      (sheet.trailingReturns !== null ||
        sheet.performanceOverview !== null ||
        sheet.quarterlyReturns.length > 0),
    hasRiskStats: sheet !== null && sheet.riskStats.length > 0,
    hasEquityMetrics: sheet !== null && sheet.equityMetrics !== null,
    hasBondMetrics: sheet !== null && sheet.bondMetrics !== null,
  };
}

export const MarketFundSheetBuilder = {
  buildMonthlyQuotes,
  buildSheet,
  buildSyncingSheet,
  buildErrorSheet,
  buildYearRows,
  buildCoverageSummary,
} as const;
