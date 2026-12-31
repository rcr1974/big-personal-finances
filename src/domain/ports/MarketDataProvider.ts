import type {
  DividendEvent,
  SplitEvent,
} from "@/shared/contracts/dividends.contract";
import type { YahooSearchQuoteType } from "@/shared/contracts/enums.contract";
import type {
  MarketFundBondMetrics,
  MarketFundEquityMetrics,
  MarketFundPerformanceOverview,
  MarketFundQuarterlyReturn,
  MarketFundRiskStat,
  MarketFundTrailingReturns,
} from "@/shared/contracts/market-fund-sheet.contract";
import type {
  XRayHoldingInput,
  XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

export type MarketPriceMode = "adjusted" | "raw";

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
  readonly priceMode?: MarketPriceMode | undefined;
}

export interface MarketSymbolSearchQuery {
  readonly query: string;
}

export interface RawMarketSymbolCandidate {
  readonly symbol: string;
  readonly name: string;
  readonly exchange: string | null;
  readonly exchangeDisplay: string | null;
  readonly quoteType: YahooSearchQuoteType;
  readonly currency: string | null;
  readonly score: number;
}

export interface MarketSymbolSearchOutput {
  readonly query: string;
  readonly currencyEnriched: boolean;
  readonly candidates: readonly RawMarketSymbolCandidate[];
}

export interface MarketInstrumentSummaryQuery {
  readonly symbol: string;
}

export interface MarketInstrumentProfileData {
  readonly shortName: string | null;
  readonly currency: string | null;
  readonly assetManager: string | null;
  readonly category: string | null;
  readonly terBps: number | null;
  readonly aumMillions: number | null;
  readonly aumCurrency: string | null;
  readonly dividendYieldBps: number | null;
  readonly description: string | null;
}

export interface MarketInstrumentXRayData {
  readonly stockBps: number | null;
  readonly bondBps: number | null;
  readonly cashBps: number | null;
  readonly otherBps: number | null;
  readonly peHundredths: number | null;
  readonly pbHundredths: number | null;
  readonly peCategoryHundredths: number | null;
  readonly pbCategoryHundredths: number | null;
  readonly topHoldings: readonly XRayHoldingInput[];
  readonly sectorWeights: readonly XRaySectorWeight[];
}

export interface MarketFundExtendedSummaryData {
  readonly exchangeName: string | null;
  readonly legalType: string | null;
  readonly fundInceptionDate: string | null;
  readonly categoryTerBps: number | null;
  readonly annualHoldingsTurnoverBps: number | null;
  readonly managerName: string | null;
  readonly managerStartDate: string | null;
  readonly morningstarOverallRating: number | null;
  readonly morningstarReturnRating: number | null;
  readonly morningstarRiskRating: number | null;
  readonly lastPriceText: string | null;
  readonly lastPriceDate: string | null;
  readonly fiftyTwoWeekLowText: string | null;
  readonly fiftyTwoWeekHighText: string | null;
  readonly fiftyDayAvgText: string | null;
  readonly twoHundredDayAvgText: string | null;
  readonly averageVolume: number | null;
  readonly trailingReturns: MarketFundTrailingReturns | null;
  readonly performanceOverview: MarketFundPerformanceOverview | null;
  readonly riskStats: readonly MarketFundRiskStat[];
  readonly equityMetrics: MarketFundEquityMetrics | null;
  readonly bondMetrics: MarketFundBondMetrics | null;
  readonly quarterlyReturns: readonly MarketFundQuarterlyReturn[];
}

export interface MarketInstrumentSummary {
  readonly symbol: string;
  readonly profile: MarketInstrumentProfileData;
  readonly xray: MarketInstrumentXRayData;
  readonly marketSheet?: MarketFundExtendedSummaryData | undefined;
}

export interface MarketFullHistoryQuery {
  readonly symbol: string;
  readonly fromDate: string; // ISO YYYY-MM-DD (inclusive)
  readonly toDate: string; // ISO YYYY-MM-DD (inclusive)
  readonly priceMode?: MarketPriceMode | undefined;
}

export interface MarketFullHistoryOutput {
  readonly meta: MarketSymbolMeta;
  readonly fromDate: string;
  readonly toDate: string;
  readonly quotes: readonly MarketDailyQuote[];
  readonly dividends: readonly DividendEvent[];
  readonly splits: readonly SplitEvent[];
}

export interface MarketDividendAndSplitQuery {
  readonly symbol: string;
  readonly fromDate: string; // ISO YYYY-MM-DD (inclusive)
  readonly toDate: string; // ISO YYYY-MM-DD (inclusive)
}

export interface MarketDividendAndSplitEvents {
  readonly meta: MarketSymbolMeta;
  readonly fromDate: string;
  readonly toDate: string;
  readonly dividends: readonly DividendEvent[];
  readonly splits: readonly SplitEvent[];
}

export interface MarketDataProvider {
  fetchDailySeries(query: MarketDailySeriesQuery): Promise<MarketDailySeries>;
  searchSymbols(
    query: MarketSymbolSearchQuery,
  ): Promise<MarketSymbolSearchOutput>;
  fetchInstrumentSummary(
    query: MarketInstrumentSummaryQuery,
  ): Promise<MarketInstrumentSummary>;
  fetchDividendAndSplitEvents(
    query: MarketDividendAndSplitQuery,
  ): Promise<MarketDividendAndSplitEvents>;
  fetchFullMarketHistory(
    query: MarketFullHistoryQuery,
  ): Promise<MarketFullHistoryOutput>;
}
