import {
  ExternalMarketDataError,
  NotFoundError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type {
  MarketDailySeries,
  MarketDataProvider,
} from "@/domain/ports/MarketDataProvider";
import type {
  ExistingMonthlyRecord,
  MarketDateWindow,
  SingleMonthPreviewResult,
} from "@/domain/services/MarketHistoryAggregator";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";
import type { YahooMonthlyBatchPreviewRowDto } from "@/shared/contracts/market-data.contract";

export type TickerFetchOutcome =
  | { readonly ok: true; readonly series: MarketDailySeries }
  | { readonly ok: false; readonly errorMessage: string };

export interface BatchTargetLike {
  readonly scope: MarketDataScope;
  readonly instrumentId: string;
}

export function partitionUniqueBatchTargets<TItem extends BatchTargetLike>(
  items: readonly TItem[],
  duplicateErrorMessage: string,
): {
  readonly analysisIds: string[];
  readonly watchlistIds: string[];
} {
  const seenTargets = new Set<string>();
  const analysisIds: string[] = [];
  const watchlistIds: string[] = [];

  for (const item of items) {
    const targetKey = `${item.scope}::${item.instrumentId}`;
    if (seenTargets.has(targetKey)) {
      throw new ValidationError(duplicateErrorMessage, {
        scope: item.scope,
        instrumentId: item.instrumentId,
      });
    }
    seenTargets.add(targetKey);

    if (item.scope === "analysis") {
      analysisIds.push(item.instrumentId);
    } else {
      watchlistIds.push(item.instrumentId);
    }
  }

  return { analysisIds, watchlistIds };
}

export function assertBatchInstrumentsExist<TItem extends BatchTargetLike>(
  items: readonly TItem[],
  analysisById: ReadonlyMap<string, unknown>,
  watchlistById: ReadonlyMap<string, unknown>,
): void {
  for (const item of items) {
    const exists =
      item.scope === "analysis"
        ? analysisById.has(item.instrumentId)
        : watchlistById.has(item.instrumentId);
    if (!exists) {
      throw new NotFoundError(
        item.scope === "analysis"
          ? "Instrumento de análisis no encontrado."
          : "Instrumento de Watchlist no encontrado.",
        { scope: item.scope, instrumentId: item.instrumentId },
      );
    }
  }
}

export async function fetchUniqueTickersSequentially(
  tickers: readonly string[],
  window: MarketDateWindow,
  marketDataProvider: MarketDataProvider,
): Promise<Map<string, TickerFetchOutcome>> {
  const uniqueTickers = Array.from(new Set(tickers));
  const outcomesByTicker = new Map<string, TickerFetchOutcome>();

  for (let i = 0; i < uniqueTickers.length; i += 1) {
    const ticker = uniqueTickers[i];
    if (ticker === undefined) {
      continue;
    }
    try {
      const series = await marketDataProvider.fetchDailySeries({
        symbol: ticker,
        fromDate: window.fromDate,
        toDate: window.toDate,
      });
      outcomesByTicker.set(ticker, { ok: true, series });
    } catch (err) {
      const errorMessage =
        err instanceof ExternalMarketDataError
          ? err.message
          : "No se ha podido consultar este ticker en Yahoo Finance.";
      outcomesByTicker.set(ticker, { ok: false, errorMessage });

      if (
        err instanceof ExternalMarketDataError &&
        err.code === "MARKET_DATA_RATE_LIMITED"
      ) {
        for (let j = i + 1; j < uniqueTickers.length; j += 1) {
          const remainingTicker = uniqueTickers[j];
          if (remainingTicker !== undefined) {
            outcomesByTicker.set(remainingTicker, { ok: false, errorMessage });
          }
        }
        break;
      }
    }
  }

  return outcomesByTicker;
}

export interface BatchRowContext {
  readonly scope: MarketDataScope;
  readonly instrumentId: string;
  readonly instrumentName: string;
  readonly instrumentIsin: string | null;
  readonly yahooTicker: string;
  readonly tickerChanged: boolean;
  readonly yearMonth: string;
  readonly isPartialPeriod: boolean;
}

export function buildErrorBatchRow(
  context: BatchRowContext,
  existingCurrent: ExistingMonthlyRecord | null,
  errorMessage: string,
): YahooMonthlyBatchPreviewRowDto {
  return {
    ...context,
    lastTradingDate: null,
    closePrice: null,
    returnBps: null,
    currency: null,
    isNonEurCurrency: false,
    status: "error",
    hasConflict: existingCurrent !== null,
    existingClosePrice: existingCurrent?.closePrice ?? null,
    existingReturnBps: existingCurrent?.returnBps ?? null,
    existingSource: existingCurrent?.source ?? null,
    defaultSelected: false,
    selectable: false,
    errorMessage,
  };
}

export function buildResolvedBatchRow(
  context: BatchRowContext,
  single: SingleMonthPreviewResult,
): YahooMonthlyBatchPreviewRowDto {
  return {
    scope: context.scope,
    instrumentId: context.instrumentId,
    instrumentName: context.instrumentName,
    instrumentIsin: context.instrumentIsin,
    yahooTicker: context.yahooTicker,
    tickerChanged: context.tickerChanged,
    yearMonth: context.yearMonth,
    lastTradingDate: single.row.lastTradingDate,
    closePrice: single.row.closePrice,
    returnBps: single.row.returnBps,
    currency: single.meta.currency,
    isNonEurCurrency: single.meta.isNonEurCurrency,
    isPartialPeriod: single.isPartialPeriod,
    status: single.row.status,
    hasConflict: single.row.hasConflict,
    existingClosePrice: single.row.existingClosePrice,
    existingReturnBps: single.row.existingReturnBps,
    existingSource: single.row.existingSource,
    defaultSelected: single.row.defaultSelected,
    selectable: single.row.selectable,
    errorMessage: single.row.status === "no_data" ? single.row.message : null,
  };
}
