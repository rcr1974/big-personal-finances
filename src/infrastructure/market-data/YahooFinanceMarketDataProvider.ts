import YahooFinance from "yahoo-finance2";
import { ExternalMarketDataError } from "@/domain/errors/DomainError";
import type {
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketDataProvider,
  MarketSymbolSearchOutput,
  MarketSymbolSearchQuery,
} from "@/domain/ports/MarketDataProvider";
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

export type {
  YahooChartCallOptions,
  YahooChartMetaLike,
  YahooChartModuleOptions,
  YahooChartQuoteLike,
  YahooChartResponse,
  YahooModuleOptions,
  YahooQuoteItemLike,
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
}

export type YahooChartClient = YahooFinanceClient;

export interface YahooFinanceMarketDataProviderOptions {
  readonly client?: YahooFinanceClient | undefined;
  readonly timeoutMs?: number | undefined;
  readonly searchTimeoutMs?: number | undefined;
}

function createDefaultYahooFinanceClient(): YahooFinanceClient {
  const client = new YahooFinance();
  return {
    chart: (symbol, queryOptions, moduleOptions) =>
      moduleOptions?.fetchOptions !== undefined
        ? client.chart(symbol, queryOptions, {
            fetchOptions: moduleOptions.fetchOptions,
          })
        : client.chart(symbol, queryOptions),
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
  };
}

export class YahooFinanceMarketDataProvider implements MarketDataProvider {
  private readonly client: YahooFinanceClient;
  private readonly timeoutMs: number;
  private readonly searchTimeoutMs: number;

  constructor(options: YahooFinanceMarketDataProviderOptions = {}) {
    this.client = options.client ?? createDefaultYahooFinanceClient();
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
        quotes: mapChartQuotes(response?.quotes),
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
}
