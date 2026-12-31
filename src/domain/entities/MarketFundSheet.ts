import { ValidationError } from "@/domain/errors/DomainError";
import { YahooTickerSchema } from "@/shared/contracts/common.contract";
import {
  MarketFundSheetSyncStatusSchema,
  type MarketFundSheetSyncStatus,
} from "@/shared/contracts/enums.contract";
import {
  MARKET_SHEET_MAX_TURNOVER_BPS,
  MarketFundBondMetricsSchema,
  MarketFundEquityMetricsSchema,
  MarketFundPerformanceOverviewSchema,
  MarketFundTrailingReturnsSchema,
  type MarketFundBondMetrics,
  type MarketFundEquityMetrics,
  type MarketFundPerformanceOverview,
  type MarketFundQuarterlyReturn,
  type MarketFundRiskStat,
  type MarketFundTrailingReturns,
} from "@/shared/contracts/market-fund-sheet.contract";
import {
  MAX_AUM_MILLIONS,
  MAX_DIVIDEND_YIELD_BPS,
} from "@/shared/contracts/watchlist-fields.contract";
import {
  normalizeMarketSheetQuarterlyReturns,
  normalizeMarketSheetRiskStats,
  validateOptionalBlock,
  validateOptionalIntRange,
  validateOptionalIsoDate,
  validateOptionalPriceText,
  validateOptionalText,
} from "./market-fund-sheet.helpers";

export interface MarketFundSheet {
  readonly id: string;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly shortName: string | null;
  readonly currency: string | null;
  readonly exchangeName: string | null;
  readonly legalType: string | null;
  readonly fundInceptionDate: string | null;
  readonly assetManager: string | null;
  readonly category: string | null;
  readonly terBps: number | null;
  readonly categoryTerBps: number | null;
  readonly aumMillions: number | null;
  readonly aumCurrency: string | null;
  readonly dividendYieldBps: number | null;
  readonly annualHoldingsTurnoverBps: number | null;
  readonly managerName: string | null;
  readonly managerStartDate: string | null;
  readonly description: string | null;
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
  readonly syncStatus: MarketFundSheetSyncStatus;
  readonly syncError: string | null;
  readonly fetchedAt: string | null;
  readonly updatedAt: string;
}

export interface CreateMarketFundSheetParams {
  readonly id: string;
  readonly userId: string;
  readonly yahooTicker: string;
  readonly shortName?: string | null | undefined;
  readonly currency?: string | null | undefined;
  readonly exchangeName?: string | null | undefined;
  readonly legalType?: string | null | undefined;
  readonly fundInceptionDate?: string | null | undefined;
  readonly assetManager?: string | null | undefined;
  readonly category?: string | null | undefined;
  readonly terBps?: number | null | undefined;
  readonly categoryTerBps?: number | null | undefined;
  readonly aumMillions?: number | null | undefined;
  readonly aumCurrency?: string | null | undefined;
  readonly dividendYieldBps?: number | null | undefined;
  readonly annualHoldingsTurnoverBps?: number | null | undefined;
  readonly managerName?: string | null | undefined;
  readonly managerStartDate?: string | null | undefined;
  readonly description?: string | null | undefined;
  readonly morningstarOverallRating?: number | null | undefined;
  readonly morningstarReturnRating?: number | null | undefined;
  readonly morningstarRiskRating?: number | null | undefined;
  readonly lastPriceText?: string | null | undefined;
  readonly lastPriceDate?: string | null | undefined;
  readonly fiftyTwoWeekLowText?: string | null | undefined;
  readonly fiftyTwoWeekHighText?: string | null | undefined;
  readonly fiftyDayAvgText?: string | null | undefined;
  readonly twoHundredDayAvgText?: string | null | undefined;
  readonly averageVolume?: number | null | undefined;
  readonly trailingReturns?: MarketFundTrailingReturns | null | undefined;
  readonly performanceOverview?: MarketFundPerformanceOverview | null | undefined;
  readonly riskStats?: readonly MarketFundRiskStat[] | undefined;
  readonly equityMetrics?: MarketFundEquityMetrics | null | undefined;
  readonly bondMetrics?: MarketFundBondMetrics | null | undefined;
  readonly quarterlyReturns?: readonly MarketFundQuarterlyReturn[] | undefined;
  readonly syncStatus?: MarketFundSheetSyncStatus | undefined;
  readonly syncError?: string | null | undefined;
  readonly fetchedAt?: string | null | undefined;
  readonly updatedAt: string;
}

function buildProfileFields(params: CreateMarketFundSheetParams) {
  return {
    shortName: validateOptionalText(params.shortName, "shortName", 120),
    currency: validateOptionalText(params.currency, "currency", 12, true),
    exchangeName: validateOptionalText(params.exchangeName, "exchangeName", 40),
    legalType: validateOptionalText(params.legalType, "legalType", 60),
    fundInceptionDate: validateOptionalIsoDate(
      params.fundInceptionDate,
      "fundInceptionDate",
    ),
    assetManager: validateOptionalText(params.assetManager, "assetManager", 100),
    category: validateOptionalText(params.category, "category", 100),
    terBps: validateOptionalIntRange(params.terBps, "terBps", 0, 10_000),
    categoryTerBps: validateOptionalIntRange(
      params.categoryTerBps,
      "categoryTerBps",
      0,
      10_000,
    ),
    aumMillions: validateOptionalIntRange(
      params.aumMillions,
      "aumMillions",
      0,
      MAX_AUM_MILLIONS,
    ),
    aumCurrency: validateOptionalText(
      params.aumCurrency,
      "aumCurrency",
      12,
      true,
    ),
    dividendYieldBps: validateOptionalIntRange(
      params.dividendYieldBps,
      "dividendYieldBps",
      0,
      MAX_DIVIDEND_YIELD_BPS,
    ),
    annualHoldingsTurnoverBps: validateOptionalIntRange(
      params.annualHoldingsTurnoverBps,
      "annualHoldingsTurnoverBps",
      0,
      MARKET_SHEET_MAX_TURNOVER_BPS,
    ),
    managerName: validateOptionalText(params.managerName, "managerName", 120),
    managerStartDate: validateOptionalIsoDate(
      params.managerStartDate,
      "managerStartDate",
    ),
    description: validateOptionalText(params.description, "description", 2000),
  };
}

function buildRatingAndPriceFields(params: CreateMarketFundSheetParams) {
  return {
    morningstarOverallRating: validateOptionalIntRange(
      params.morningstarOverallRating,
      "morningstarOverallRating",
      1,
      5,
    ),
    morningstarReturnRating: validateOptionalIntRange(
      params.morningstarReturnRating,
      "morningstarReturnRating",
      1,
      5,
    ),
    morningstarRiskRating: validateOptionalIntRange(
      params.morningstarRiskRating,
      "morningstarRiskRating",
      1,
      5,
    ),
    lastPriceText: validateOptionalPriceText(
      params.lastPriceText,
      "lastPriceText",
    ),
    lastPriceDate: validateOptionalIsoDate(
      params.lastPriceDate,
      "lastPriceDate",
    ),
    fiftyTwoWeekLowText: validateOptionalPriceText(
      params.fiftyTwoWeekLowText,
      "fiftyTwoWeekLowText",
    ),
    fiftyTwoWeekHighText: validateOptionalPriceText(
      params.fiftyTwoWeekHighText,
      "fiftyTwoWeekHighText",
    ),
    fiftyDayAvgText: validateOptionalPriceText(
      params.fiftyDayAvgText,
      "fiftyDayAvgText",
    ),
    twoHundredDayAvgText: validateOptionalPriceText(
      params.twoHundredDayAvgText,
      "twoHundredDayAvgText",
    ),
    averageVolume: validateOptionalIntRange(
      params.averageVolume,
      "averageVolume",
      0,
      Number.MAX_SAFE_INTEGER,
    ),
  };
}

function buildStructuredBlockFields(params: CreateMarketFundSheetParams) {
  return {
    trailingReturns: validateOptionalBlock(
      params.trailingReturns,
      MarketFundTrailingReturnsSchema,
      "trailingReturns",
    ),
    performanceOverview: validateOptionalBlock(
      params.performanceOverview,
      MarketFundPerformanceOverviewSchema,
      "performanceOverview",
    ),
    riskStats: normalizeMarketSheetRiskStats(params.riskStats),
    equityMetrics: validateOptionalBlock(
      params.equityMetrics,
      MarketFundEquityMetricsSchema,
      "equityMetrics",
    ),
    bondMetrics: validateOptionalBlock(
      params.bondMetrics,
      MarketFundBondMetricsSchema,
      "bondMetrics",
    ),
    quarterlyReturns: normalizeMarketSheetQuarterlyReturns(
      params.quarterlyReturns,
    ),
  };
}

export function createMarketFundSheet(
  params: CreateMarketFundSheetParams,
): MarketFundSheet {
  const parsedTicker = YahooTickerSchema.safeParse(params.yahooTicker);
  if (!parsedTicker.success) {
    throw new ValidationError("Ticker de Yahoo Finance no válido.", {
      field: "yahooTicker",
    });
  }
  const parsedStatus = MarketFundSheetSyncStatusSchema.safeParse(
    params.syncStatus ?? "idle",
  );
  if (!parsedStatus.success) {
    throw new ValidationError("Estado de sincronización no válido.", {
      field: "syncStatus",
    });
  }

  return {
    id: params.id,
    userId: params.userId,
    yahooTicker: parsedTicker.data,
    ...buildProfileFields(params),
    ...buildRatingAndPriceFields(params),
    ...buildStructuredBlockFields(params),
    syncStatus: parsedStatus.data,
    syncError: validateOptionalText(params.syncError, "syncError", 300),
    fetchedAt: validateOptionalText(params.fetchedAt, "fetchedAt", 64),
    updatedAt: params.updatedAt,
  };
}
