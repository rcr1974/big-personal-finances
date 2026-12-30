import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import type {
  MarketDataScope,
  XRayBlockSource,
  XRayCoverageStatus,
  XRaySnapshotScope,
} from "@/shared/contracts/enums.contract";

export function createEnrichmentTables(params: {
  readonly defaultUserId: string;
  readonly vehicleIdRef: () => AnySQLiteColumn;
  readonly analysisInstrumentIdRef: () => AnySQLiteColumn;
  readonly watchlistInstrumentIdRef: () => AnySQLiteColumn;
}) {
  const {
    defaultUserId,
    vehicleIdRef,
    analysisInstrumentIdRef,
    watchlistInstrumentIdRef,
  } = params;

  const instrumentXraySnapshots = sqliteTable(
    "instrument_xray_snapshots",
    {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull().default(defaultUserId),
      scope: text("scope").$type<XRaySnapshotScope>().notNull(),
      vehicleId: text("vehicle_id").references(vehicleIdRef, {
        onDelete: "cascade",
      }),
      analysisInstrumentId: text("analysis_instrument_id").references(
        analysisInstrumentIdRef,
        { onDelete: "cascade" },
      ),
      watchlistInstrumentId: text("watchlist_instrument_id").references(
        watchlistInstrumentIdRef,
        { onDelete: "cascade" },
      ),
      yahooTicker: text("yahoo_ticker"),
      coverageStatus: text("coverage_status")
        .$type<XRayCoverageStatus>()
        .notNull(),
      stockBps: integer("stock_bps"),
      bondBps: integer("bond_bps"),
      cashBps: integer("cash_bps"),
      otherBps: integer("other_bps"),
      assetAllocationSource: text("asset_allocation_source")
        .$type<XRayBlockSource>()
        .notNull()
        .default("yahoo"),
      peHundredths: integer("pe_hundredths"),
      pbHundredths: integer("pb_hundredths"),
      peCategoryHundredths: integer("pe_category_hundredths"),
      pbCategoryHundredths: integer("pb_category_hundredths"),
      topHoldingsJson: text("top_holdings_json").notNull().default("[]"),
      sectorWeightsJson: text("sector_weights_json").notNull().default("[]"),
      sectorWeightsSource: text("sector_weights_source")
        .$type<XRayBlockSource>()
        .notNull()
        .default("yahoo"),
      fetchedAt: text("fetched_at"),
      updatedAt: text("updated_at").notNull(),
    },
    (table) => [
      uniqueIndex("instrument_xray_snapshots_user_vehicle_idx").on(
        table.userId,
        table.vehicleId,
      ),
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

  const instrumentDividendSnapshots = sqliteTable(
    "instrument_dividend_snapshots",
    {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull().default(defaultUserId),
      scope: text("scope").$type<MarketDataScope>().notNull(),
      analysisInstrumentId: text("analysis_instrument_id").references(
        analysisInstrumentIdRef,
        { onDelete: "cascade" },
      ),
      watchlistInstrumentId: text("watchlist_instrument_id").references(
        watchlistInstrumentIdRef,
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

  return { instrumentXraySnapshots, instrumentDividendSnapshots };
}
