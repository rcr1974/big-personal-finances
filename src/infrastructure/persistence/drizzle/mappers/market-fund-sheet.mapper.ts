import { z } from "zod";
import type { MarketFundSheet } from "@/domain/entities/MarketFundSheet";
import { httpLogger } from "@/infrastructure/http/logger";
import type { marketFundSheets } from "@/infrastructure/persistence/drizzle/schema";
import {
  MAX_MARKET_FUND_QUARTERLY_RETURNS,
  MAX_MARKET_FUND_RISK_STATS,
  MarketFundBondMetricsSchema,
  MarketFundEquityMetricsSchema,
  MarketFundPerformanceOverviewSchema,
  MarketFundQuarterlyReturnSchema,
  MarketFundRiskStatSchema,
  MarketFundTrailingReturnsSchema,
} from "@/shared/contracts/market-fund-sheet.contract";

export type MarketFundSheetRow = typeof marketFundSheets.$inferSelect;
export type NewMarketFundSheetRow = typeof marketFundSheets.$inferInsert;

const RiskStatsArraySchema = z
  .array(MarketFundRiskStatSchema)
  .max(MAX_MARKET_FUND_RISK_STATS);

const QuarterlyReturnsArraySchema = z
  .array(MarketFundQuarterlyReturnSchema)
  .max(MAX_MARKET_FUND_QUARTERLY_RETURNS);

function parseJsonWithFallback<T>(params: {
  readonly raw: string | null;
  readonly schema: z.ZodType<T>;
  readonly fallback: T;
  readonly field: string;
  readonly sheetId: string;
}): T {
  const { raw, schema, fallback, field, sheetId } = params;
  if (raw === null) {
    return fallback;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      httpLogger.warn("corrupted_snapshot_json", {
        mapper: "market_fund_sheet",
        field,
        sheetId,
        reason: "schema_validation_error",
      });
      return fallback;
    }
    return validated.data;
  } catch {
    httpLogger.warn("corrupted_snapshot_json", {
      mapper: "market_fund_sheet",
      field,
      sheetId,
      reason: "json_parse_error",
    });
    return fallback;
  }
}

export function mapRowToMarketFundSheet(
  row: MarketFundSheetRow,
): MarketFundSheet {
  return {
    id: row.id,
    userId: row.userId,
    yahooTicker: row.yahooTicker,
    shortName: row.shortName,
    currency: row.currency,
    exchangeName: row.exchangeName,
    legalType: row.legalType,
    fundInceptionDate: row.fundInceptionDate,
    assetManager: row.assetManager,
    category: row.category,
    terBps: row.terBps,
    categoryTerBps: row.categoryTerBps,
    aumMillions: row.aumMillions,
    aumCurrency: row.aumCurrency,
    dividendYieldBps: row.dividendYieldBps,
    annualHoldingsTurnoverBps: row.annualHoldingsTurnoverBps,
    managerName: row.managerName,
    managerStartDate: row.managerStartDate,
    description: row.description,
    morningstarOverallRating: row.morningstarOverallRating,
    morningstarReturnRating: row.morningstarReturnRating,
    morningstarRiskRating: row.morningstarRiskRating,
    lastPriceText: row.lastPriceText,
    lastPriceDate: row.lastPriceDate,
    fiftyTwoWeekLowText: row.fiftyTwoWeekLowText,
    fiftyTwoWeekHighText: row.fiftyTwoWeekHighText,
    fiftyDayAvgText: row.fiftyDayAvgText,
    twoHundredDayAvgText: row.twoHundredDayAvgText,
    averageVolume: row.averageVolume,
    trailingReturns: parseJsonWithFallback({
      raw: row.trailingReturnsJson,
      schema: MarketFundTrailingReturnsSchema.nullable(),
      fallback: null,
      field: "trailingReturnsJson",
      sheetId: row.id,
    }),
    performanceOverview: parseJsonWithFallback({
      raw: row.performanceOverviewJson,
      schema: MarketFundPerformanceOverviewSchema.nullable(),
      fallback: null,
      field: "performanceOverviewJson",
      sheetId: row.id,
    }),
    riskStats: parseJsonWithFallback({
      raw: row.riskStatsJson,
      schema: RiskStatsArraySchema,
      fallback: [],
      field: "riskStatsJson",
      sheetId: row.id,
    }),
    equityMetrics: parseJsonWithFallback({
      raw: row.equityMetricsJson,
      schema: MarketFundEquityMetricsSchema.nullable(),
      fallback: null,
      field: "equityMetricsJson",
      sheetId: row.id,
    }),
    bondMetrics: parseJsonWithFallback({
      raw: row.bondMetricsJson,
      schema: MarketFundBondMetricsSchema.nullable(),
      fallback: null,
      field: "bondMetricsJson",
      sheetId: row.id,
    }),
    quarterlyReturns: parseJsonWithFallback({
      raw: row.quarterlyReturnsJson,
      schema: QuarterlyReturnsArraySchema,
      fallback: [],
      field: "quarterlyReturnsJson",
      sheetId: row.id,
    }),
    syncStatus: row.syncStatus,
    syncError: row.syncError,
    fetchedAt: row.fetchedAt,
    updatedAt: row.updatedAt,
  };
}

export function mapMarketFundSheetToRow(
  userId: string,
  sheet: MarketFundSheet,
): NewMarketFundSheetRow {
  return {
    id: sheet.id,
    userId,
    yahooTicker: sheet.yahooTicker,
    shortName: sheet.shortName,
    currency: sheet.currency,
    exchangeName: sheet.exchangeName,
    legalType: sheet.legalType,
    fundInceptionDate: sheet.fundInceptionDate,
    assetManager: sheet.assetManager,
    category: sheet.category,
    terBps: sheet.terBps,
    categoryTerBps: sheet.categoryTerBps,
    aumMillions: sheet.aumMillions,
    aumCurrency: sheet.aumCurrency,
    dividendYieldBps: sheet.dividendYieldBps,
    annualHoldingsTurnoverBps: sheet.annualHoldingsTurnoverBps,
    managerName: sheet.managerName,
    managerStartDate: sheet.managerStartDate,
    description: sheet.description,
    morningstarOverallRating: sheet.morningstarOverallRating,
    morningstarReturnRating: sheet.morningstarReturnRating,
    morningstarRiskRating: sheet.morningstarRiskRating,
    lastPriceText: sheet.lastPriceText,
    lastPriceDate: sheet.lastPriceDate,
    fiftyTwoWeekLowText: sheet.fiftyTwoWeekLowText,
    fiftyTwoWeekHighText: sheet.fiftyTwoWeekHighText,
    fiftyDayAvgText: sheet.fiftyDayAvgText,
    twoHundredDayAvgText: sheet.twoHundredDayAvgText,
    averageVolume: sheet.averageVolume,
    trailingReturnsJson:
      sheet.trailingReturns === null
        ? null
        : JSON.stringify(sheet.trailingReturns),
    performanceOverviewJson:
      sheet.performanceOverview === null
        ? null
        : JSON.stringify(sheet.performanceOverview),
    riskStatsJson: JSON.stringify(sheet.riskStats),
    equityMetricsJson:
      sheet.equityMetrics === null ? null : JSON.stringify(sheet.equityMetrics),
    bondMetricsJson:
      sheet.bondMetrics === null ? null : JSON.stringify(sheet.bondMetrics),
    quarterlyReturnsJson: JSON.stringify(sheet.quarterlyReturns),
    syncStatus: sheet.syncStatus,
    syncError: sheet.syncError,
    fetchedAt: sheet.fetchedAt,
    updatedAt: sheet.updatedAt,
  };
}
