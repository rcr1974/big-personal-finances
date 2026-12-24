export interface MarketDailyQuote {
  readonly date: string; // ISO YYYY-MM-DD
  readonly closePrice: string; // Decimal exacto positivo <= 6 decimales
}

export interface MarketSymbolMeta {
  readonly symbol: string;
  readonly shortName: string | null;
  readonly exchangeName: string | null;
  readonly currency: string | null;
}

export interface MarketDailySeries {
  readonly meta: MarketSymbolMeta;
  readonly quotes: readonly MarketDailyQuote[];
}

export interface MarketDailySeriesQuery {
  readonly symbol: string;
  readonly fromDate: string; // ISO YYYY-MM-DD (inclusive)
  readonly toDate: string; // ISO YYYY-MM-DD (inclusive)
}

export interface MarketDataProvider {
  fetchDailySeries(query: MarketDailySeriesQuery): Promise<MarketDailySeries>;
}
