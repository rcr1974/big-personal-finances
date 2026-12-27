import {
  ExternalMarketDataError,
  ValidationError,
} from "@/domain/errors/DomainError";
import type {
  MarketDailySeries,
  MarketDailySeriesQuery,
  MarketDataProvider,
  MarketDividendAndSplitEvents,
  MarketDividendAndSplitQuery,
  MarketInstrumentSummary,
  MarketInstrumentSummaryQuery,
  MarketSymbolSearchOutput,
  MarketSymbolSearchQuery,
} from "@/domain/ports/MarketDataProvider";
import {
  IsoDateSchema,
  YahooTickerSchema,
} from "@/shared/contracts/common.contract";
import { YahooSearchQuerySchema } from "@/shared/contracts/market-data-search.contract";
import {
  buildDefaultEventFixtures,
  buildDefaultSummaryFixtures,
} from "./fake-market-enrichment-fixtures";
import { matchDefaultSearchFixtures } from "./fake-market-search-fixtures";
import { buildDefaultSeriesFixtures } from "./fake-market-series-fixtures";

export interface FakeMarketDataProviderOptions {
  readonly seriesBySymbol?:
    | Readonly<Record<string, MarketDailySeries>>
    | undefined;
  readonly rawSeriesBySymbol?:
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
  readonly summaryBySymbol?:
    | Readonly<Record<string, MarketInstrumentSummary>>
    | undefined;
  readonly summaryErrorsBySymbol?:
    | Readonly<Record<string, ExternalMarketDataError>>
    | undefined;
  readonly eventsBySymbol?:
    | Readonly<Record<string, MarketDividendAndSplitEvents>>
    | undefined;
  readonly eventsErrorsBySymbol?:
    | Readonly<Record<string, ExternalMarketDataError>>
    | undefined;
}

function populateMap<T>(
  target: Map<string, T>,
  entries: Readonly<Record<string, T>> | undefined,
): void {
  for (const [key, value] of Object.entries(entries ?? {})) {
    target.set(key.trim().toUpperCase(), value);
  }
}

export class FakeMarketDataProvider implements MarketDataProvider {
  private readonly seriesMap: Map<string, MarketDailySeries>;
  private readonly rawSeriesMap: Map<string, MarketDailySeries>;
  private readonly errorsMap: Map<string, ExternalMarketDataError>;
  private readonly searchResultsMap: Map<string, MarketSymbolSearchOutput>;
  private readonly searchErrorsMap: Map<string, ExternalMarketDataError>;
  private readonly summaryMap: Map<string, MarketInstrumentSummary>;
  private readonly summaryErrorsMap: Map<string, ExternalMarketDataError>;
  private readonly eventsMap: Map<string, MarketDividendAndSplitEvents>;
  private readonly eventsErrorsMap: Map<string, ExternalMarketDataError>;
  readonly calls: MarketDailySeriesQuery[] = [];
  readonly searchCalls: MarketSymbolSearchQuery[] = [];
  readonly summaryCalls: MarketInstrumentSummaryQuery[] = [];
  readonly eventCalls: MarketDividendAndSplitQuery[] = [];

  constructor(options: FakeMarketDataProviderOptions = {}) {
    this.seriesMap = buildDefaultSeriesFixtures();
    this.rawSeriesMap = new Map();
    this.errorsMap = new Map();
    this.searchResultsMap = new Map();
    this.searchErrorsMap = new Map();
    this.summaryMap = buildDefaultSummaryFixtures();
    this.summaryErrorsMap = new Map();
    this.eventsMap = buildDefaultEventFixtures();
    this.eventsErrorsMap = new Map();

    populateMap(this.seriesMap, options.seriesBySymbol);
    populateMap(this.rawSeriesMap, options.rawSeriesBySymbol);
    populateMap(this.errorsMap, options.errorsBySymbol);
    populateMap(this.searchResultsMap, options.searchResultsByQuery);
    populateMap(this.searchErrorsMap, options.searchErrorsByQuery);
    populateMap(this.summaryMap, options.summaryBySymbol);
    populateMap(this.summaryErrorsMap, options.summaryErrorsBySymbol);
    populateMap(this.eventsMap, options.eventsBySymbol);
    populateMap(this.eventsErrorsMap, options.eventsErrorsBySymbol);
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
      ...(query.priceMode !== undefined ? { priceMode: query.priceMode } : {}),
    });

    const configuredError = this.errorsMap.get(symbol);
    if (configuredError !== undefined) {
      throw configuredError;
    }

    const series =
      query.priceMode === "raw"
        ? (this.rawSeriesMap.get(symbol) ?? this.seriesMap.get(symbol))
        : this.seriesMap.get(symbol);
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

  async fetchInstrumentSummary(
    query: MarketInstrumentSummaryQuery,
  ): Promise<MarketInstrumentSummary> {
    const parsedSymbol = YahooTickerSchema.safeParse(query.symbol);
    if (!parsedSymbol.success) {
      throw new ValidationError(
        parsedSymbol.error.issues[0]?.message ??
          "Formato de ticker Yahoo no válido.",
        { field: "symbol" },
      );
    }

    const symbol = parsedSymbol.data;
    this.summaryCalls.push({ symbol });

    const configuredError =
      this.summaryErrorsMap.get(symbol) ?? this.errorsMap.get(symbol);
    if (configuredError !== undefined) {
      throw configuredError;
    }

    const summary = this.summaryMap.get(symbol);
    if (summary === undefined) {
      throw new ExternalMarketDataError(
        "MARKET_DATA_NOT_FOUND",
        "No se ha encontrado el ticker indicado en Yahoo Finance.",
        404,
        { symbol },
      );
    }

    return summary;
  }

  async fetchDividendAndSplitEvents(
    query: MarketDividendAndSplitQuery,
  ): Promise<MarketDividendAndSplitEvents> {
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
        "El rango de fechas solicitado para dividendos/splits no es válido.",
        { fromDate: query.fromDate, toDate: query.toDate },
      );
    }

    const symbol = parsedSymbol.data;
    this.eventCalls.push({
      symbol,
      fromDate: query.fromDate,
      toDate: query.toDate,
    });

    const configuredError =
      this.eventsErrorsMap.get(symbol) ?? this.errorsMap.get(symbol);
    if (configuredError !== undefined) {
      throw configuredError;
    }

    const events = this.eventsMap.get(symbol);
    if (events === undefined) {
      throw new ExternalMarketDataError(
        "MARKET_DATA_NOT_FOUND",
        "No se ha encontrado el ticker indicado en Yahoo Finance.",
        404,
        { symbol },
      );
    }

    return {
      meta: events.meta,
      fromDate: query.fromDate,
      toDate: query.toDate,
      dividends: events.dividends.filter(
        (d) => d.date >= query.fromDate && d.date <= query.toDate,
      ),
      splits: events.splits.filter(
        (s) => s.date >= query.fromDate && s.date <= query.toDate,
      ),
    };
  }
}
