import YahooFinance from "yahoo-finance2";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import type {
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketDataProvider,
  MarketDividendAndSplitEvents,
  MarketDividendAndSplitQuery,
  MarketFullHistoryOutput,
  MarketFullHistoryQuery,
  MarketInstrumentSummary,
  MarketInstrumentSummaryQuery,
  MarketSymbolSearchOutput,
  MarketSymbolSearchQuery,
} from "@/domain/ports/MarketDataProvider";
import { safeYahooFetch } from "./safe-yahoo-fetch";
import {
  mapChartMeta,
  mapChartQuotes,
  mapProviderError,
  runWithTimeout,
  validateDailySeriesQuery,
  type YahooChartCallOptions,
  type YahooChartMetaLike,
  type YahooChartModuleOptions,
  type YahooChartQuoteLike,
  type YahooChartResponse,
  type YahooModuleOptions,
} from "./yahoo-chart.helpers";
import {
  mapChartDividends,
  mapChartSplits,
  validateDividendEventsQuery,
  type YahooChartDividendLike,
  type YahooChartEventsLike,
  type YahooChartSplitLike,
} from "./yahoo-events.helpers";
import {
  DEFAULT_SEARCH_TIMEOUT_MS,
  SEARCH_QUOTES_COUNT,
  enrichCandidatesWithQuoteCurrencies,
  filterAndNormalizeSearchQuotes,
  validateSearchQuery,
  type YahooQuoteItemLike,
  type YahooSearchCallOptions,
  type YahooSearchQuoteLike,
  type YahooSearchResponse,
} from "./yahoo-search.helpers";
import {
  QUOTE_SUMMARY_MODULES,
  mapQuoteSummaryResponse,
  validateSummarySymbol,
  type YahooQuoteSummaryCallOptions,
  type YahooQuoteSummaryModule,
  type YahooQuoteSummaryResponse,
} from "./yahoo-summary.helpers";

export type {
  YahooChartCallOptions,
  YahooChartDividendLike,
  YahooChartEventsLike,
  YahooChartMetaLike,
  YahooChartModuleOptions,
  YahooChartQuoteLike,
  YahooChartResponse,
  YahooChartSplitLike,
  YahooModuleOptions,
  YahooQuoteItemLike,
  YahooQuoteSummaryCallOptions,
  YahooQuoteSummaryModule,
  YahooQuoteSummaryResponse,
  YahooSearchCallOptions,
  YahooSearchQuoteLike,
  YahooSearchResponse,
};

const DEFAULT_TIMEOUT_MS = 15_000;

export interface YahooFinanceClient {
  chart(
    symbol: string,
    queryOptions: YahooChartCallOptions,
    moduleOptions?: YahooModuleOptions,
  ): Promise<YahooChartResponse>;
  search?:
    | ((
        query: string,
        queryOptions: YahooSearchCallOptions,
        moduleOptions?: YahooModuleOptions,
      ) => Promise<YahooSearchResponse>)
    | undefined;
  quote?:
    | ((
        symbols: string[],
        moduleOptions?: YahooModuleOptions,
      ) => Promise<readonly YahooQuoteItemLike[]>)
    | undefined;
  quoteSummary?:
    | ((
        symbol: string,
        queryOptions: YahooQuoteSummaryCallOptions,
        moduleOptions?: YahooModuleOptions,
      ) => Promise<YahooQuoteSummaryResponse>)
    | undefined;
}

export type YahooChartClient = YahooFinanceClient;

export interface YahooFinanceMarketDataProviderOptions {
  readonly client?: YahooFinanceClient | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly timeoutMs?: number | undefined;
  readonly searchTimeoutMs?: number | undefined;
}

function createDefaultYahooFinanceClient(
  fetchImpl: typeof fetch = safeYahooFetch,
): YahooFinanceClient {
  const client = new YahooFinance({ fetch: fetchImpl });
  return {
    chart: (symbol, queryOptions, moduleOptions) => {
      const options = {
        period1: queryOptions.period1,
        period2: queryOptions.period2,
        interval: queryOptions.interval,
        ...(queryOptions.events !== undefined
          ? { events: queryOptions.events }
          : {}),
      };
      return moduleOptions?.fetchOptions !== undefined
        ? client.chart(symbol, options, {
            fetchOptions: moduleOptions.fetchOptions,
          })
        : client.chart(symbol, options);
    },
    search: (query, queryOptions, moduleOptions) =>
      moduleOptions?.fetchOptions !== undefined
        ? client.search(query, queryOptions, {
            fetchOptions: moduleOptions.fetchOptions,
          })
        : client.search(query, queryOptions),
    quote: async (symbols, moduleOptions) => {
      const items =
        moduleOptions?.fetchOptions !== undefined
          ? await client.quote(
              symbols,
              { return: "array" },
              { fetchOptions: moduleOptions.fetchOptions },
            )
          : await client.quote(symbols, { return: "array" });
      return items.map((item) => ({
        symbol: typeof item.symbol === "string" ? item.symbol : null,
        currency: typeof item.currency === "string" ? item.currency : null,
      }));
    },
    quoteSummary: (symbol, queryOptions, moduleOptions) =>
      moduleOptions?.fetchOptions !== undefined
        ? client.quoteSummary(symbol, queryOptions, {
            fetchOptions: moduleOptions.fetchOptions,
          })
        : client.quoteSummary(symbol, queryOptions),
  };
}

export class YahooFinanceMarketDataProvider implements MarketDataProvider {
  private readonly client: YahooFinanceClient;
  private readonly timeoutMs: number;
  private readonly searchTimeoutMs: number;

  constructor(options: YahooFinanceMarketDataProviderOptions = {}) {
    this.client =
      options.client ?? createDefaultYahooFinanceClient(options.fetchImpl);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.searchTimeoutMs = options.searchTimeoutMs ?? DEFAULT_SEARCH_TIMEOUT_MS;
  }

  async fetchDailySeries(
    query: MarketDailySeriesQuery,
  ): Promise<MarketDailySeries> {
    const { symbol, period1, period2 } = validateDailySeriesQuery(query);

    try {
      const response = await runWithTimeout(this.timeoutMs, (signal) =>
        this.client.chart(
          symbol,
          { period1, period2, interval: "1d" },
          { fetchOptions: { signal } },
        ),
      );

      return {
        meta: mapChartMeta(response?.meta, symbol),
        quotes: mapChartQuotes(response?.quotes, query.priceMode),
      };
    } catch (error) {
      throw mapProviderError({ error, mode: "chart", details: { symbol } });
    }
  }

  async searchSymbols(
    query: MarketSymbolSearchQuery,
  ): Promise<MarketSymbolSearchOutput> {
    const normalizedQuery = validateSearchQuery(query);
    const searchFn = this.client.search;

    if (searchFn === undefined) {
      throw new ExternalMarketDataError(
        "MARKET_DATA_UNAVAILABLE",
        "No se ha podido realizar la búsqueda en Yahoo Finance en este momento.",
        502,
      );
    }

    const startedAt = Date.now();
    let rawResponse: YahooSearchResponse;

    try {
      rawResponse = await runWithTimeout(this.searchTimeoutMs, (signal) =>
        searchFn(
          normalizedQuery,
          { quotesCount: SEARCH_QUOTES_COUNT, newsCount: 0 },
          { fetchOptions: { signal } },
        ),
      );
    } catch (error) {
      throw mapProviderError({ error, mode: "search", details: {} });
    }

    const filteredCandidates = filterAndNormalizeSearchQuotes(
      rawResponse?.quotes,
    );
    const remainingTimeoutMs = this.searchTimeoutMs - (Date.now() - startedAt);
    const enriched = await enrichCandidatesWithQuoteCurrencies({
      quoteFn: this.client.quote,
      candidates: filteredCandidates,
      remainingTimeoutMs,
    });

    return {
      query: normalizedQuery,
      currencyEnriched: enriched.currencyEnriched,
      candidates: enriched.candidates,
    };
  }

  async fetchInstrumentSummary(
    query: MarketInstrumentSummaryQuery,
  ): Promise<MarketInstrumentSummary> {
    const symbol = validateSummarySymbol(query.symbol);
    const summaryFn = this.client.quoteSummary;

    if (summaryFn === undefined) {
      throw new ExternalMarketDataError(
        "MARKET_DATA_UNAVAILABLE",
        "No se ha podido obtener la ficha enriquecida desde Yahoo Finance en este momento.",
        502,
        { symbol },
      );
    }

    try {
      const response = await runWithTimeout(this.timeoutMs, (signal) =>
        summaryFn(
          symbol,
          { modules: [...QUOTE_SUMMARY_MODULES] },
          { fetchOptions: { signal } },
        ),
      );
      return mapQuoteSummaryResponse(symbol, response);
    } catch (error) {
      throw mapProviderError({ error, mode: "summary", details: { symbol } });
    }
  }

  async fetchDividendAndSplitEvents(
    query: MarketDividendAndSplitQuery,
  ): Promise<MarketDividendAndSplitEvents> {
    const { symbol, fromDate, toDate, period1, period2 } =
      validateDividendEventsQuery(query);

    try {
      const response = await runWithTimeout(this.timeoutMs, (signal) =>
        this.client.chart(
          symbol,
          { period1, period2, interval: "1d", events: "div|split" },
          { fetchOptions: { signal } },
        ),
      );

      return {
        meta: mapChartMeta(response?.meta, symbol),
        fromDate,
        toDate,
        dividends: mapChartDividends(
          response?.events?.dividends,
          fromDate,
          toDate,
        ),
        splits: mapChartSplits(response?.events?.splits, fromDate, toDate),
      };
    } catch (error) {
      throw mapProviderError({ error, mode: "events", details: { symbol } });
    }
  }

  async fetchFullMarketHistory(
    query: MarketFullHistoryQuery,
  ): Promise<MarketFullHistoryOutput> {
    const { symbol, period1, period2 } = validateDailySeriesQuery(query);

    try {
      const response = await runWithTimeout(this.timeoutMs, (signal) =>
        this.client.chart(
          symbol,
          { period1, period2, interval: "1d", events: "div|split" },
          { fetchOptions: { signal } },
        ),
      );

      return {
        meta: mapChartMeta(response?.meta, symbol),
        fromDate: query.fromDate,
        toDate: query.toDate,
        quotes: mapChartQuotes(response?.quotes, query.priceMode),
        dividends: mapChartDividends(
          response?.events?.dividends,
          query.fromDate,
          query.toDate,
        ),
        splits: mapChartSplits(
          response?.events?.splits,
          query.fromDate,
          query.toDate,
        ),
      };
    } catch (error) {
      throw mapProviderError({ error, mode: "chart", details: { symbol } });
    }
  }
}
