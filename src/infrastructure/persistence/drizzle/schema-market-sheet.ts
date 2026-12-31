import {
  foreignKey,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type { MarketFundSheetSyncStatus } from "@/shared/contracts/enums.contract";

export function createMarketSheetTables(defaultUserId: string) {
  const marketFundSheets = sqliteTable(
    "market_fund_sheets",
    {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull().default(defaultUserId),
      yahooTicker: text("yahoo_ticker").notNull(),
      shortName: text("short_name"),
      currency: text("currency"),
      exchangeName: text("exchange_name"),
      legalType: text("legal_type"),
      fundInceptionDate: text("fund_inception_date"),
      assetManager: text("asset_manager"),
      category: text("category"),
      terBps: integer("ter_bps"),
      categoryTerBps: integer("category_ter_bps"),
      aumMillions: integer("aum_millions"),
      aumCurrency: text("aum_currency"),
      dividendYieldBps: integer("dividend_yield_bps"),
      annualHoldingsTurnoverBps: integer("annual_holdings_turnover_bps"),
      managerName: text("manager_name"),
      managerStartDate: text("manager_start_date"),
      description: text("description"),
      morningstarOverallRating: integer("morningstar_overall_rating"),
      morningstarReturnRating: integer("morningstar_return_rating"),
      morningstarRiskRating: integer("morningstar_risk_rating"),
      lastPriceText: text("last_price_text"),
      lastPriceDate: text("last_price_date"),
      fiftyTwoWeekLowText: text("fifty_two_week_low_text"),
      fiftyTwoWeekHighText: text("fifty_two_week_high_text"),
      fiftyDayAvgText: text("fifty_day_avg_text"),
      twoHundredDayAvgText: text("two_hundred_day_avg_text"),
      averageVolume: integer("average_volume"),
      trailingReturnsJson: text("trailing_returns_json"),
      performanceOverviewJson: text("performance_overview_json"),
      riskStatsJson: text("risk_stats_json").notNull().default("[]"),
      equityMetricsJson: text("equity_metrics_json"),
      bondMetricsJson: text("bond_metrics_json"),
      quarterlyReturnsJson: text("quarterly_returns_json")
        .notNull()
        .default("[]"),
      syncStatus: text("sync_status")
        .$type<MarketFundSheetSyncStatus>()
        .notNull()
        .default("idle"),
      syncError: text("sync_error"),
      fetchedAt: text("fetched_at"),
      updatedAt: text("updated_at").notNull(),
    },
    (table) => [
      uniqueIndex("market_fund_sheets_user_ticker_idx").on(
        table.userId,
        table.yahooTicker,
      ),
    ],
  );

  const marketFundMonthlyQuotes = sqliteTable(
    "market_fund_monthly_quotes",
    {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull().default(defaultUserId),
      yahooTicker: text("yahoo_ticker").notNull(),
      yearMonth: text("year_month").notNull(),
      lastTradingDate: text("last_trading_date").notNull(),
      closePrice: text("close_price").notNull(),
      returnBps: integer("return_bps"),
      isPartialMonth: integer("is_partial_month", { mode: "boolean" })
        .notNull()
        .default(false),
      updatedAt: text("updated_at").notNull(),
    },
    (table) => [
      uniqueIndex("market_fund_monthly_quotes_user_ticker_month_idx").on(
        table.userId,
        table.yahooTicker,
        table.yearMonth,
      ),
      foreignKey({
        columns: [table.userId, table.yahooTicker],
        foreignColumns: [marketFundSheets.userId, marketFundSheets.yahooTicker],
        name: "market_fund_monthly_quotes_sheet_fk",
      }).onDelete("cascade"),
    ],
  );

  return { marketFundSheets, marketFundMonthlyQuotes };
}
