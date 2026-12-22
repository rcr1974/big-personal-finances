import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  AccountType,
  GoalScope,
  GoalType,
  InstrumentType,
  ReturnSource,
  TransactionType,
  VehicleType,
} from "@/shared/contracts/enums.contract";

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("local-user"),
  name: text("name").notNull(),
  institution: text("institution").notNull(),
  type: text("type").$type<AccountType>().notNull(),
  initialBalanceCents: integer("initial_balance_cents").notNull().default(0),
  startMonth: text("start_month").notNull(),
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
  type: text("type").$type<VehicleType>().notNull(),
  institution: text("institution").notNull(),
  initialValueCents: integer("initial_value_cents").notNull().default(0),
  startMonth: text("start_month").notNull(),
  infoUnits: text("info_units"),
  infoUnitPriceCents: integer("info_unit_price_cents"),
  infoUpdatedAt: text("info_updated_at"),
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

export const schema = {
  accounts,
  monthlyFlows,
  vehicles,
  valuations,
  capitalTransactions,
  annualGoals,
  appSettings,
  analysisInstruments,
  instrumentAnnualReturns,
  instrumentMonthlyReturns,
};
