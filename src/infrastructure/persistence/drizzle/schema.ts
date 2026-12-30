import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import type {
  AccountType,
  GoalScope,
  GoalType,
  InstrumentType,
  MarketDataScope,
  PatrimonialBucket,
  ReturnSource,
  TransactionType,
  VehicleType,
  WatchlistLinkProvider,
  XRayCoverageStatus,
} from "@/shared/contracts/enums.contract";
import { createCatalogOptionsTable } from "./schema-catalog-options";
import { createRetirementTables } from "./schema-retirement";
import { createStressTestTables } from "./schema-stress-test";

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("local-user"),
  name: text("name").notNull(),
  institution: text("institution").notNull(),
  type: text("type").$type<AccountType>().notNull(),
  initialBalanceCents: integer("initial_balance_cents").notNull().default(0),
  startMonth: text("start_month").notNull(),
  bucketKey: text("bucket_key").$type<PatrimonialBucket>(),
  kidRiskLevel: integer("kid_risk_level"),
  archivedAt: text("archived_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const monthlyFlows = sqliteTable(
  "monthly_flows",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id),
    yearMonth: text("year_month").notNull(),
    incomeCents: integer("income_cents").notNull().default(0),
    expenseCents: integer("expense_cents").notNull().default(0),
    adjustmentCents: integer("adjustment_cents").notNull().default(0),
    isClosed: integer("is_closed", { mode: "boolean" })
      .notNull()
      .default(false),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("monthly_flows_user_account_month_idx").on(
      table.userId,
      table.accountId,
      table.yearMonth,
    ),
  ],
);

export const vehicles = sqliteTable("vehicles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("local-user"),
  name: text("name").notNull(),
  isinOrTicker: text("isin_or_ticker"),
  yahooTicker: text("yahoo_ticker"),
  type: text("type").$type<VehicleType>().notNull(),
  institution: text("institution").notNull(),
  initialValueCents: integer("initial_value_cents").notNull().default(0),
  startMonth: text("start_month").notNull(),
  infoUnits: text("info_units"),
  infoUnitPriceCents: integer("info_unit_price_cents"),
  infoUpdatedAt: text("info_updated_at"),
  bucketKey: text("bucket_key").$type<PatrimonialBucket>(),
  kidRiskLevel: integer("kid_risk_level"),
  archivedAt: text("archived_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const valuations = sqliteTable(
  "valuations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    vehicleId: text("vehicle_id")
      .notNull()
      .references(() => vehicles.id),
    yearMonth: text("year_month").notNull(),
    totalValueCents: integer("total_value_cents").notNull(),
    infoUnits: text("info_units"),
    infoUnitPriceCents: integer("info_unit_price_cents"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("valuations_user_vehicle_month_idx").on(
      table.userId,
      table.vehicleId,
      table.yearMonth,
    ),
  ],
);

export const capitalTransactions = sqliteTable("capital_transactions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("local-user"),
  date: text("date").notNull(),
  yearMonth: text("year_month").notNull(),
  type: text("type").$type<TransactionType>().notNull(),
  sourceAccountId: text("source_account_id").references(() => accounts.id),
  targetAccountId: text("target_account_id").references(() => accounts.id),
  sourceVehicleId: text("source_vehicle_id").references(() => vehicles.id),
  targetVehicleId: text("target_vehicle_id").references(() => vehicles.id),
  amountCents: integer("amount_cents").notNull(),
  isFullLiquidation: integer("is_full_liquidation", { mode: "boolean" })
    .notNull()
    .default(false),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
});

export const annualGoals = sqliteTable("annual_goals", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("local-user"),
  year: integer("year").notNull(),
  name: text("name").notNull(),
  type: text("type").$type<GoalType>().notNull(),
  scope: text("scope").$type<GoalScope>().notNull(),
  scopeIdsJson: text("scope_ids_json").notNull().default("[]"),
  targetCents: integer("target_cents").notNull(),
  priorAccumulatedCents: integer("prior_accumulated_cents")
    .notNull()
    .default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  userId: text("user_id").primaryKey().default("local-user"),
  currency: text("currency").notNull().default("EUR"),
  anomalyThresholdPct: integer("anomaly_threshold_pct").notNull().default(25),
  anomalyAlertsEnabled: integer("anomaly_alerts_enabled", { mode: "boolean" })
    .notNull()
    .default(true),
  lastBackupAt: text("last_backup_at"),
  updatedAt: text("updated_at").notNull(),
});

export const analysisInstruments = sqliteTable(
  "analysis_instruments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    name: text("name").notNull(),
    isinOrTicker: text("isin_or_ticker"),
    yahooTicker: text("yahoo_ticker"),
    type: text("type").$type<InstrumentType>().notNull(),
    linkedVehicleId: text("linked_vehicle_id").references(() => vehicles.id, {
      onDelete: "set null",
    }),
    benchmarkKey: text("benchmark_key"),
    isBenchmark: integer("is_benchmark", { mode: "boolean" })
      .notNull()
      .default(false),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("analysis_instruments_user_benchmark_key_idx").on(
      table.userId,
      table.benchmarkKey,
    ),
    uniqueIndex("analysis_instruments_user_linked_vehicle_idx").on(
      table.userId,
      table.linkedVehicleId,
    ),
  ],
);

export const instrumentAnnualReturns = sqliteTable(
  "instrument_annual_returns",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    instrumentId: text("instrument_id")
      .notNull()
      .references(() => analysisInstruments.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    returnBps: integer("return_bps").notNull(),
    source: text("source").$type<ReturnSource>().notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("instrument_annual_returns_user_instrument_year_idx").on(
      table.userId,
      table.instrumentId,
      table.year,
    ),
  ],
);

export const instrumentMonthlyReturns = sqliteTable(
  "instrument_monthly_returns",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    instrumentId: text("instrument_id")
      .notNull()
      .references(() => analysisInstruments.id, { onDelete: "cascade" }),
    yearMonth: text("year_month").notNull(),
    closePrice: text("close_price"),
    returnBps: integer("return_bps"),
    source: text("source").$type<ReturnSource>().notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("instrument_monthly_returns_user_instrument_month_idx").on(
      table.userId,
      table.instrumentId,
      table.yearMonth,
    ),
  ],
);

export const watchlistInstruments = sqliteTable(
  "watchlist_instruments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    name: text("name").notNull(),
    isin: text("isin"),
    ticker: text("ticker"),
    yahooTicker: text("yahoo_ticker"),
    morningstarId: text("morningstar_id"),
    type: text("type").$type<InstrumentType>().notNull(),
    assetManager: text("asset_manager"),
    category: text("category"),
    aumMillions: integer("aum_millions"),
    aumCurrency: text("aum_currency"),
    dividendYieldBps: integer("dividend_yield_bps"),
    terBps: integer("ter_bps"),
    benchmarkInstrumentId: text("benchmark_instrument_id").references(
      (): AnySQLiteColumn => watchlistInstruments.id,
      { onDelete: "set null" },
    ),
    benchmarkLabel: text("benchmark_label"),
    linkedVehicleId: text("linked_vehicle_id").references(() => vehicles.id, {
      onDelete: "set null",
    }),
    benchmarkKey: text("benchmark_key"),
    isBenchmark: integer("is_benchmark", { mode: "boolean" })
      .notNull()
      .default(false),
    description: text("description"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("watchlist_instruments_user_benchmark_key_idx").on(
      table.userId,
      table.benchmarkKey,
    ),
  ],
);

export const watchlistLinks = sqliteTable("watchlist_links", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("local-user"),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => watchlistInstruments.id, { onDelete: "cascade" }),
  provider: text("provider").$type<WatchlistLinkProvider>().notNull(),
  label: text("label").notNull(),
  url: text("url").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const watchlistTags = sqliteTable(
  "watchlist_tags",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    instrumentId: text("instrument_id")
      .notNull()
      .references(() => watchlistInstruments.id, { onDelete: "cascade" }),
    tag: text("tag").notNull(),
    normalizedTag: text("normalized_tag").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("watchlist_tags_user_instrument_tag_idx").on(
      table.userId,
      table.instrumentId,
      table.normalizedTag,
    ),
  ],
);

export const watchlistAnnualReturns = sqliteTable(
  "watchlist_annual_returns",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    instrumentId: text("instrument_id")
      .notNull()
      .references(() => watchlistInstruments.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    returnBps: integer("return_bps").notNull(),
    source: text("source").$type<ReturnSource>().notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("watchlist_annual_returns_user_instrument_year_idx").on(
      table.userId,
      table.instrumentId,
      table.year,
    ),
  ],
);

export const watchlistMonthlyReturns = sqliteTable(
  "watchlist_monthly_returns",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    instrumentId: text("instrument_id")
      .notNull()
      .references(() => watchlistInstruments.id, { onDelete: "cascade" }),
    yearMonth: text("year_month").notNull(),
    closePrice: text("close_price"),
    returnBps: integer("return_bps"),
    source: text("source").$type<ReturnSource>().notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("watchlist_monthly_returns_user_instrument_month_idx").on(
      table.userId,
      table.instrumentId,
      table.yearMonth,
    ),
  ],
);

export const bucketTargets = sqliteTable(
  "bucket_targets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    bucketKey: text("bucket_key").$type<PatrimonialBucket>().notNull(),
    targetBps: integer("target_bps").notNull(),
    toleranceBps: integer("tolerance_bps").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("bucket_targets_user_bucket_idx").on(
      table.userId,
      table.bucketKey,
    ),
  ],
);

export const instrumentXraySnapshots = sqliteTable(
  "instrument_xray_snapshots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    scope: text("scope").$type<MarketDataScope>().notNull(),
    analysisInstrumentId: text("analysis_instrument_id").references(
      () => analysisInstruments.id,
      { onDelete: "cascade" },
    ),
    watchlistInstrumentId: text("watchlist_instrument_id").references(
      () => watchlistInstruments.id,
      { onDelete: "cascade" },
    ),
    yahooTicker: text("yahoo_ticker").notNull(),
    coverageStatus: text("coverage_status")
      .$type<XRayCoverageStatus>()
      .notNull(),
    stockBps: integer("stock_bps"),
    bondBps: integer("bond_bps"),
    cashBps: integer("cash_bps"),
    otherBps: integer("other_bps"),
    peHundredths: integer("pe_hundredths"),
    pbHundredths: integer("pb_hundredths"),
    peCategoryHundredths: integer("pe_category_hundredths"),
    pbCategoryHundredths: integer("pb_category_hundredths"),
    topHoldingsJson: text("top_holdings_json").notNull().default("[]"),
    sectorWeightsJson: text("sector_weights_json").notNull().default("[]"),
    fetchedAt: text("fetched_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("instrument_xray_snapshots_user_analysis_idx").on(
      table.userId,
      table.analysisInstrumentId,
    ),
    uniqueIndex("instrument_xray_snapshots_user_watchlist_idx").on(
      table.userId,
      table.watchlistInstrumentId,
    ),
  ],
);

export const instrumentDividendSnapshots = sqliteTable(
  "instrument_dividend_snapshots",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().default("local-user"),
    scope: text("scope").$type<MarketDataScope>().notNull(),
    analysisInstrumentId: text("analysis_instrument_id").references(
      () => analysisInstruments.id,
      { onDelete: "cascade" },
    ),
    watchlistInstrumentId: text("watchlist_instrument_id").references(
      () => watchlistInstruments.id,
      { onDelete: "cascade" },
    ),
    yahooTicker: text("yahoo_ticker").notNull(),
    currency: text("currency"),
    fromDate: text("from_date").notNull(),
    toDate: text("to_date").notNull(),
    dividendsJson: text("dividends_json").notNull().default("[]"),
    splitsJson: text("splits_json").notNull().default("[]"),
    fetchedAt: text("fetched_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("instrument_dividend_snapshots_user_analysis_idx").on(
      table.userId,
      table.analysisInstrumentId,
    ),
    uniqueIndex("instrument_dividend_snapshots_user_watchlist_idx").on(
      table.userId,
      table.watchlistInstrumentId,
    ),
  ],
);

const stressTestTables = createStressTestTables({
  defaultUserId: "local-user",
  vehicleIdRef: () => vehicles.id,
});

export const stressTestAssumptions = stressTestTables.stressTestAssumptions;
export const stressTestCustomCrises = stressTestTables.stressTestCustomCrises;

const catalogOptionsTables = createCatalogOptionsTable("local-user");
export const catalogOptions = catalogOptionsTables.catalogOptions;

const retirementTables = createRetirementTables("local-user");
export const retirementScenarios = retirementTables.retirementScenarios;

export const schema = {
  accounts,
  monthlyFlows,
  vehicles,
  valuations,
  capitalTransactions,
  annualGoals,
  appSettings,
  catalogOptions,
  analysisInstruments,
  instrumentAnnualReturns,
  instrumentMonthlyReturns,
  watchlistInstruments,
  watchlistLinks,
  watchlistTags,
  watchlistAnnualReturns,
  watchlistMonthlyReturns,
  bucketTargets,
  instrumentXraySnapshots,
  instrumentDividendSnapshots,
  stressTestAssumptions,
  stressTestCustomCrises,
  retirementScenarios,
};
