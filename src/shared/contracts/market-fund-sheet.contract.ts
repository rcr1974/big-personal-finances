import { z } from "zod";
import {
  IsoDateSchema,
  YahooTickerSchema,
  YearMonthSchema,
} from "./common.contract";
import { MarketFundSheetSyncStatusSchema } from "./enums.contract";
import {
  ClosePriceTextSchema,
  InstrumentDetailYearRowSchema,
} from "./instruments.contract";
import {
  MARKET_SHEET_MAX_TURNOVER_BPS,
  MAX_MARKET_FUND_MONTHLY_QUOTES,
  MAX_MARKET_FUND_QUARTERLY_RETURNS,
  MAX_MARKET_FUND_RISK_STATS,
  MarketFundBondMetricsSchema,
  MarketFundEquityMetricsSchema,
  MarketFundPerformanceOverviewSchema,
  MarketFundQuarterlyReturnSchema,
  MarketFundRiskStatSchema,
  MarketFundTrailingReturnsSchema,
  MarketSheetReturnBpsSchema,
} from "./market-fund-sheet-blocks.contract";
import {
  AumMillionsSchema,
  DividendYieldBpsSchema,
  TerBpsSchema,
} from "./watchlist-fields.contract";

export {
  MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS,
  MARKET_SHEET_MAX_RETURN_BPS,
  MARKET_SHEET_MAX_TURNOVER_BPS,
  MARKET_SHEET_MIN_RETURN_BPS,
  MAX_MARKET_FUND_MONTHLY_QUOTES,
  MAX_MARKET_FUND_QUARTERLY_RETURNS,
  MAX_MARKET_FUND_RISK_STATS,
  MarketFundBondMetricsSchema,
  MarketFundBondRatingsSchema,
  MarketFundEquityMetricsSchema,
  MarketFundPerformanceOverviewSchema,
  MarketFundQuarterlyReturnSchema,
  MarketFundRiskStatSchema,
  MarketFundTrailingRankSchema,
  MarketFundTrailingReturnsSchema,
  MarketFundTrailingReturnWindowSchema,
  MarketSheetAllocationBpsSchema,
  MarketSheetNonNegativeBpsSchema,
  MarketSheetNonNegativeHundredthsSchema,
  MarketSheetRankPercentSchema,
  MarketSheetReturnBpsSchema,
  MarketSheetRiskPeriodSchema,
  MarketSheetSignedHundredthsSchema,
  type MarketFundBondMetrics,
  type MarketFundBondRatings,
  type MarketFundEquityMetrics,
  type MarketFundPerformanceOverview,
  type MarketFundQuarterlyReturn,
  type MarketFundRiskStat,
  type MarketFundTrailingRank,
  type MarketFundTrailingReturns,
  type MarketFundTrailingReturnWindow,
  type MarketSheetRiskPeriod,
} from "./market-fund-sheet-blocks.contract";

export const MorningstarRatingSchema = z
  .number()
  .int("La calificación Morningstar debe ser un entero entre 1 y 5")
  .min(1)
  .max(5);

export const MarketSheetTurnoverBpsSchema = z
  .number()
  .int("La rotación anual en bps debe ser un entero no negativo")
  .min(0)
  .max(MARKET_SHEET_MAX_TURNOVER_BPS);

export const MarketFundSheetDtoSchema = z.object({
  id: z.string().uuid(),
  yahooTicker: YahooTickerSchema,
  shortName: z.string().trim().min(1).max(120).nullable(),
  currency: z.string().trim().min(1).max(12).nullable(),
  exchangeName: z.string().trim().min(1).max(40).nullable(),
  legalType: z.string().trim().min(1).max(60).nullable(),
  fundInceptionDate: IsoDateSchema.nullable(),
  assetManager: z.string().trim().min(1).max(100).nullable(),
  category: z.string().trim().min(1).max(100).nullable(),
  terBps: TerBpsSchema.nullable(),
  categoryTerBps: TerBpsSchema.nullable(),
  aumMillions: AumMillionsSchema.nullable(),
  aumCurrency: z.string().trim().min(1).max(12).nullable(),
  dividendYieldBps: DividendYieldBpsSchema.nullable(),
  annualHoldingsTurnoverBps: MarketSheetTurnoverBpsSchema.nullable(),
  managerName: z.string().trim().min(1).max(120).nullable(),
  managerStartDate: IsoDateSchema.nullable(),
  description: z.string().max(2000).nullable(),
  morningstarOverallRating: MorningstarRatingSchema.nullable(),
  morningstarReturnRating: MorningstarRatingSchema.nullable(),
  morningstarRiskRating: MorningstarRatingSchema.nullable(),
  lastPriceText: ClosePriceTextSchema.nullable(),
  lastPriceDate: IsoDateSchema.nullable(),
  fiftyTwoWeekLowText: ClosePriceTextSchema.nullable(),
  fiftyTwoWeekHighText: ClosePriceTextSchema.nullable(),
  fiftyDayAvgText: ClosePriceTextSchema.nullable(),
  twoHundredDayAvgText: ClosePriceTextSchema.nullable(),
  averageVolume: z.number().int().min(0).nullable(),
  trailingReturns: MarketFundTrailingReturnsSchema.nullable(),
  performanceOverview: MarketFundPerformanceOverviewSchema.nullable(),
  riskStats: z
    .array(MarketFundRiskStatSchema)
    .max(MAX_MARKET_FUND_RISK_STATS),
  equityMetrics: MarketFundEquityMetricsSchema.nullable(),
  bondMetrics: MarketFundBondMetricsSchema.nullable(),
  quarterlyReturns: z
    .array(MarketFundQuarterlyReturnSchema)
    .max(MAX_MARKET_FUND_QUARTERLY_RETURNS),
  syncStatus: MarketFundSheetSyncStatusSchema,
  syncError: z.string().max(300).nullable(),
  fetchedAt: z.string().datetime().nullable(),
  updatedAt: z.string().datetime(),
});
export type MarketFundSheetDto = z.infer<typeof MarketFundSheetDtoSchema>;

export const MarketFundMonthlyQuoteDtoSchema = z.object({
  id: z.string().uuid(),
  yahooTicker: YahooTickerSchema,
  yearMonth: YearMonthSchema,
  lastTradingDate: IsoDateSchema,
  closePrice: ClosePriceTextSchema,
  returnBps: MarketSheetReturnBpsSchema.nullable(),
  isPartialMonth: z.boolean(),
  updatedAt: z.string().datetime(),
});
export type MarketFundMonthlyQuoteDto = z.infer<
  typeof MarketFundMonthlyQuoteDtoSchema
>;

export const MarketFundLinkedEntitySummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(120),
});
export type MarketFundLinkedEntitySummaryDto = z.infer<
  typeof MarketFundLinkedEntitySummarySchema
>;

export const MarketFundLinkedEntitiesDtoSchema = z.object({
  vehicles: z.array(MarketFundLinkedEntitySummarySchema),
  analysisInstruments: z.array(MarketFundLinkedEntitySummarySchema),
  watchlistInstruments: z.array(MarketFundLinkedEntitySummarySchema),
});
export type MarketFundLinkedEntitiesDto = z.infer<
  typeof MarketFundLinkedEntitiesDtoSchema
>;

export const MarketFundCoverageSummaryDtoSchema = z.object({
  monthlyQuotesCount: z
    .number()
    .int()
    .min(0)
    .max(MAX_MARKET_FUND_MONTHLY_QUOTES),
  firstYearMonth: YearMonthSchema.nullable(),
  lastYearMonth: YearMonthSchema.nullable(),
  yearsCount: z.number().int().min(0),
  hasPerformance: z.boolean(),
  hasRiskStats: z.boolean(),
  hasEquityMetrics: z.boolean(),
  hasBondMetrics: z.boolean(),
});
export type MarketFundCoverageSummaryDto = z.infer<
  typeof MarketFundCoverageSummaryDtoSchema
>;

export const GetMarketFundSheetResponseSchema = z.object({
  exists: z.boolean(),
  yahooTicker: YahooTickerSchema,
  sheet: MarketFundSheetDtoSchema.nullable(),
  monthlyQuotes: z
    .array(MarketFundMonthlyQuoteDtoSchema)
    .max(MAX_MARKET_FUND_MONTHLY_QUOTES),
  yearRows: z.array(InstrumentDetailYearRowSchema),
  coverageSummary: MarketFundCoverageSummaryDtoSchema,
  linkedEntities: MarketFundLinkedEntitiesDtoSchema,
});
export type GetMarketFundSheetResponseDto = z.infer<
  typeof GetMarketFundSheetResponseSchema
>;

export const SyncMarketFundSheetInputSchema = z.object({
  yahooTicker: YahooTickerSchema,
  forceRefresh: z.boolean().optional().default(false),
});
export type SyncMarketFundSheetInput = z.input<
  typeof SyncMarketFundSheetInputSchema
>;
export type ParsedSyncMarketFundSheetInput = z.output<
  typeof SyncMarketFundSheetInputSchema
>;

export const SyncMarketFundSheetPropagatedCountsSchema = z.object({
  xrayTargetsUpdated: z.number().int().min(0),
  dividendTargetsUpdated: z.number().int().min(0),
  analysisInstrumentsUpdated: z.number().int().min(0),
  watchlistInstrumentsUpdated: z.number().int().min(0),
});
export type SyncMarketFundSheetPropagatedCountsDto = z.infer<
  typeof SyncMarketFundSheetPropagatedCountsSchema
>;

export const SyncMarketFundSheetResponseSchema = z.object({
  reusedCache: z.boolean(),
  warnings: z.array(z.string().max(300)),
  sheet: MarketFundSheetDtoSchema,
  monthlyQuotesCount: z
    .number()
    .int()
    .min(0)
    .max(MAX_MARKET_FUND_MONTHLY_QUOTES),
  propagated: SyncMarketFundSheetPropagatedCountsSchema,
});
export type SyncMarketFundSheetResponseDto = z.infer<
  typeof SyncMarketFundSheetResponseSchema
>;
