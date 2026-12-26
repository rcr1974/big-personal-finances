import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type {
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketDataProvider,
  MarketSymbolSearchOutput,
  MarketSymbolSearchQuery,
} from "@/domain/ports/MarketDataProvider";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import { YahooSearchQuerySchema } from "@/shared/contracts/market-data-search.contract";
import { matchDefaultSearchFixtures } from "./fake-market-search-fixtures";
import { buildDefaultSeriesFixtures } from "./fake-market-series-fixtures";

export interface FakeMarketDataProviderOptions {
  readonly seriesBySymbol?:
    | Readonly<Record<string, MarketDailySeries>>
    | undefined;
  readonly errorsBySymbol?:
    | Readonly<Record<string, ExternalMarketDataError>>
    | undefined;
  readonly searchResultsByQuery?:
    | Readonly<Record<string, MarketSymbolSearchOutput>>
    | undefined;
  readonly searchErrorsByQuery?:
    | Readonly<Record<string, ExternalMarketDataError>>
    | undefined;
}

export class FakeMarketDataProvider implements MarketDataProvider {
  private readonly seriesMap: Map<string, MarketDailySeries>;
  private readonly errorsMap: Map<string, ExternalMarketDataError>;
  private readonly searchResultsMap: Map<string, MarketSymbolSearchOutput>;
  private readonly searchErrorsMap: Map<string, ExternalMarketDataError>;
  readonly calls: MarketDailySeriesQuery[] = [];
  readonly searchCalls: MarketSymbolSearchQuery[] = [];

  constructor(options: FakeMarketDataProviderOptions = {}) {
    this.seriesMap = buildDefaultSeriesFixtures();
    this.errorsMap = new Map();
    this.searchResultsMap = new Map();
    this.searchErrorsMap = new Map();

    for (const [symbol, series] of Object.entries(
      options.seriesBySymbol ?? {},
    )) {
      this.seriesMap.set(symbol.trim().toUpperCase(), series);
    }
    for (const [symbol, error] of Object.entries(
      options.errorsBySymbol ?? {},
    )) {
      this.errorsMap.set(symbol.trim().toUpperCase(), error);
    }
    for (const [query, output] of Object.entries(
      options.searchResultsByQuery ?? {},
    )) {
      this.searchResultsMap.set(query.trim().toUpperCase(), output);
    }
    for (const [query, error] of Object.entries(
      options.searchErrorsByQuery ?? {},
    )) {
      this.searchErrorsMap.set(query.trim().toUpperCase(), error);
    }
  }

  async fetchDailySeries(
    query: MarketDailySeriesQuery,
  ): Promise<MarketDailySeries> {
    const parsedSymbol = YahooTickerSchema.safeParse(query.symbol);
    if (!parsedSymbol.success) {
      throw new ValidationError(
        parsedSymbol.error.issues[0]?.message ??
          "Formato de ticker Yahoo no válido.",
        { field: "symbol" },
      );
    }
    if (
      !IsoDateSchema.safeParse(query.fromDate).success ||
      !IsoDateSchema.safeParse(query.toDate).success ||
      query.fromDate > query.toDate
    ) {
      throw new ValidationError(
        "El rango de fechas solicitado para Yahoo Finance no es válido.",
        { fromDate: query.fromDate, toDate: query.toDate },
      );
    }

    const symbol = parsedSymbol.data;
    this.calls.push({
      symbol,
      fromDate: query.fromDate,
      toDate: query.toDate,
    });

    const configuredError = this.errorsMap.get(symbol);
    if (configuredError !== undefined) {
      throw configuredError;
    }

    const series = this.seriesMap.get(symbol);
    if (series === undefined) {
      throw new ExternalMarketDataError(
        "MARKET_DATA_NOT_FOUND",
        "No se ha encontrado el ticker indicado en Yahoo Finance.",
        404,
        { symbol },
      );
    }

    return {
      meta: series.meta,
      quotes: series.quotes.filter(
        (quote) => quote.date >= query.fromDate && quote.date <= query.toDate,
      ),
    };
  }

  async searchSymbols(
    query: MarketSymbolSearchQuery,
  ): Promise<MarketSymbolSearchOutput> {
    const parsed = YahooSearchQuerySchema.safeParse({ q: query.query });
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ??
          "Consulta de búsqueda no válida para Yahoo Finance.",
        { field: "q" },
      );
    }

    const normalizedQuery = parsed.data.q;
    const key = normalizedQuery.toUpperCase();
    this.searchCalls.push({ query: normalizedQuery });

    const configuredError = this.searchErrorsMap.get(key);
    if (configuredError !== undefined) {
      throw configuredError;
    }

    const customOutput = this.searchResultsMap.get(key);
    if (customOutput !== undefined) {
      return customOutput;
    }

    return {
      query: normalizedQuery,
      currencyEnriched: true,
      candidates: matchDefaultSearchFixtures(normalizedQuery),
    };
  }
}
