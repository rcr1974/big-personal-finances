import { z } from "zod";
import { AnalysisYearSchema } from "./instruments.contract";

export const MARKET_SHEET_MIN_RETURN_BPS = -100_000;
export const MARKET_SHEET_MAX_RETURN_BPS = 1_000_000;
export const MARKET_SHEET_MAX_TURNOVER_BPS = 1_000_000;
export const MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS = 1_000_000_000;
export const MAX_MARKET_FUND_MONTHLY_QUOTES = 600;
export const MAX_MARKET_FUND_RISK_STATS = 5;
export const MAX_MARKET_FUND_QUARTERLY_RETURNS = 25;

export const MarketSheetReturnBpsSchema = z
  .number()
  .int("El valor en puntos básicos debe ser entero")
  .min(MARKET_SHEET_MIN_RETURN_BPS)
  .max(MARKET_SHEET_MAX_RETURN_BPS);

export const MarketSheetAllocationBpsSchema = z
  .number()
  .int("El peso en puntos básicos debe ser entero")
  .min(0)
  .max(10_000);

export const MarketSheetNonNegativeBpsSchema = z
  .number()
  .int("El valor en puntos básicos debe ser un entero no negativo")
  .min(0)
  .max(MARKET_SHEET_MAX_RETURN_BPS);

export const MarketSheetSignedHundredthsSchema = z
  .number()
  .int("El ratio en centésimas debe ser entero")
  .min(-1_000_000)
  .max(1_000_000);

export const MarketSheetNonNegativeHundredthsSchema = z
  .number()
  .int("El ratio en centésimas debe ser un entero no negativo")
  .min(0)
  .max(1_000_000);

export const MarketSheetRankPercentSchema = z
  .number()
  .int("El rango en categoría debe ser un entero entre 1 y 100")
  .min(1)
  .max(100);

export const MarketSheetRiskPeriodSchema = z.enum(["3y", "5y", "10y"]);
export type MarketSheetRiskPeriod = z.infer<typeof MarketSheetRiskPeriodSchema>;

export const MarketFundTrailingReturnWindowSchema = z.object({
  ytdBps: MarketSheetReturnBpsSchema.nullable(),
  oneMonthBps: MarketSheetReturnBpsSchema.nullable(),
  threeMonthBps: MarketSheetReturnBpsSchema.nullable(),
  oneYearBps: MarketSheetReturnBpsSchema.nullable(),
  threeYearBps: MarketSheetReturnBpsSchema.nullable(),
  fiveYearBps: MarketSheetReturnBpsSchema.nullable(),
  tenYearBps: MarketSheetReturnBpsSchema.nullable(),
  lastBullMktBps: MarketSheetReturnBpsSchema.nullable(),
  lastBearMktBps: MarketSheetReturnBpsSchema.nullable(),
});
export type MarketFundTrailingReturnWindow = z.infer<
  typeof MarketFundTrailingReturnWindowSchema
>;

export const MarketFundTrailingRankSchema = z.object({
  ytd: MarketSheetRankPercentSchema.nullable(),
  oneMonth: MarketSheetRankPercentSchema.nullable(),
  threeMonth: MarketSheetRankPercentSchema.nullable(),
  oneYear: MarketSheetRankPercentSchema.nullable(),
  threeYear: MarketSheetRankPercentSchema.nullable(),
  fiveYear: MarketSheetRankPercentSchema.nullable(),
  tenYear: MarketSheetRankPercentSchema.nullable(),
});
export type MarketFundTrailingRank = z.infer<
  typeof MarketFundTrailingRankSchema
>;

export const MarketFundTrailingReturnsSchema = z.object({
  fund: MarketFundTrailingReturnWindowSchema,
  category: MarketFundTrailingReturnWindowSchema,
  rankInCategory: MarketFundTrailingRankSchema,
});
export type MarketFundTrailingReturns = z.infer<
  typeof MarketFundTrailingReturnsSchema
>;

export const MarketFundPerformanceOverviewSchema = z.object({
  numYearsUp: z.number().int().min(0).max(200).nullable(),
  numYearsDown: z.number().int().min(0).max(200).nullable(),
  bestOneYrBps: MarketSheetReturnBpsSchema.nullable(),
  worstOneYrBps: MarketSheetReturnBpsSchema.nullable(),
  bestThreeYrBps: MarketSheetReturnBpsSchema.nullable(),
  worstThreeYrBps: MarketSheetReturnBpsSchema.nullable(),
});
export type MarketFundPerformanceOverview = z.infer<
  typeof MarketFundPerformanceOverviewSchema
>;

export const MarketFundRiskStatSchema = z.object({
  period: MarketSheetRiskPeriodSchema,
  alphaBps: MarketSheetReturnBpsSchema.nullable(),
  categoryAlphaBps: MarketSheetReturnBpsSchema.nullable(),
  betaHundredths: MarketSheetSignedHundredthsSchema.nullable(),
  categoryBetaHundredths: MarketSheetSignedHundredthsSchema.nullable(),
  rSquaredBps: MarketSheetAllocationBpsSchema.nullable(),
  categoryRSquaredBps: MarketSheetAllocationBpsSchema.nullable(),
  stdDevBps: MarketSheetNonNegativeBpsSchema.nullable(),
  categoryStdDevBps: MarketSheetNonNegativeBpsSchema.nullable(),
  sharpeHundredths: MarketSheetSignedHundredthsSchema.nullable(),
  categorySharpeHundredths: MarketSheetSignedHundredthsSchema.nullable(),
  treynorHundredths: MarketSheetSignedHundredthsSchema.nullable(),
  categoryTreynorHundredths: MarketSheetSignedHundredthsSchema.nullable(),
  meanAnnualReturnBps: MarketSheetReturnBpsSchema.nullable(),
  categoryMeanAnnualReturnBps: MarketSheetReturnBpsSchema.nullable(),
});
export type MarketFundRiskStat = z.infer<typeof MarketFundRiskStatSchema>;

export const MarketFundEquityMetricsSchema = z.object({
  medianMarketCapMillions: z
    .number()
    .int()
    .min(0)
    .max(MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS)
    .nullable(),
  categoryMedianMarketCapMillions: z
    .number()
    .int()
    .min(0)
    .max(MARKET_SHEET_MAX_MEDIAN_CAP_MILLIONS)
    .nullable(),
  peHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  categoryPeHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  pbHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  categoryPbHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  psHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  categoryPsHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  pcfHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  categoryPcfHundredths: MarketSheetNonNegativeHundredthsSchema.nullable(),
  earningsGrowth3yBps: MarketSheetReturnBpsSchema.nullable(),
  categoryEarningsGrowth3yBps: MarketSheetReturnBpsSchema.nullable(),
});
export type MarketFundEquityMetrics = z.infer<
  typeof MarketFundEquityMetricsSchema
>;

export const MarketFundBondRatingsSchema = z.object({
  aaaBps: MarketSheetAllocationBpsSchema.nullable(),
  aaBps: MarketSheetAllocationBpsSchema.nullable(),
  aBps: MarketSheetAllocationBpsSchema.nullable(),
  bbbBps: MarketSheetAllocationBpsSchema.nullable(),
  bbBps: MarketSheetAllocationBpsSchema.nullable(),
  bBps: MarketSheetAllocationBpsSchema.nullable(),
  belowBBps: MarketSheetAllocationBpsSchema.nullable(),
  usGovernmentBps: MarketSheetAllocationBpsSchema.nullable(),
  otherBps: MarketSheetAllocationBpsSchema.nullable(),
});
export type MarketFundBondRatings = z.infer<typeof MarketFundBondRatingsSchema>;

export const MarketFundBondMetricsSchema = z.object({
  ratings: MarketFundBondRatingsSchema,
  effectiveDurationHundredths:
    MarketSheetNonNegativeHundredthsSchema.nullable(),
  effectiveMaturityHundredths:
    MarketSheetNonNegativeHundredthsSchema.nullable(),
  creditQuality: z.string().trim().min(1).max(24).nullable(),
});
export type MarketFundBondMetrics = z.infer<typeof MarketFundBondMetricsSchema>;

export const MarketFundQuarterlyReturnSchema = z.object({
  year: AnalysisYearSchema,
  q1Bps: MarketSheetReturnBpsSchema.nullable(),
  q2Bps: MarketSheetReturnBpsSchema.nullable(),
  q3Bps: MarketSheetReturnBpsSchema.nullable(),
  q4Bps: MarketSheetReturnBpsSchema.nullable(),
});
export type MarketFundQuarterlyReturn = z.infer<
  typeof MarketFundQuarterlyReturnSchema
>;
