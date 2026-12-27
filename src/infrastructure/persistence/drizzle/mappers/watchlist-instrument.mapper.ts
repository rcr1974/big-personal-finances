import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { watchlistInstruments } from "@/infrastructure/persistence/drizzle/schema";

export type WatchlistInstrumentRow = typeof watchlistInstruments.$inferSelect;
export type NewWatchlistInstrumentRow =
  typeof watchlistInstruments.$inferInsert;

export function mapRowToWatchlistInstrument(
  row: WatchlistInstrumentRow,
): WatchlistInstrument {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    isin: row.isin,
    ticker: row.ticker,
    yahooTicker: row.yahooTicker,
    morningstarId: row.morningstarId,
    type: row.type,
    assetManager: row.assetManager,
    category: row.category,
    aumMillions: row.aumMillions,
    aumCurrency: row.aumCurrency,
    dividendYieldBps: row.dividendYieldBps,
    terBps: row.terBps,
    benchmarkInstrumentId: row.benchmarkInstrumentId,
    benchmarkLabel: row.benchmarkLabel,
    linkedVehicleId: row.linkedVehicleId,
    benchmarkKey: row.benchmarkKey,
    isBenchmark: row.isBenchmark,
    description: row.description,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapWatchlistInstrumentToRow(
  userId: string,
  instrument: WatchlistInstrument,
): NewWatchlistInstrumentRow {
  return {
    id: instrument.id,
    userId,
    name: instrument.name,
    isin: instrument.isin,
    ticker: instrument.ticker,
    yahooTicker: instrument.yahooTicker,
    morningstarId: instrument.morningstarId,
    type: instrument.type,
    assetManager: instrument.assetManager,
    category: instrument.category,
    aumMillions: instrument.aumMillions,
    aumCurrency: instrument.aumCurrency,
    dividendYieldBps: instrument.dividendYieldBps,
    terBps: instrument.terBps,
    benchmarkInstrumentId: instrument.benchmarkInstrumentId,
    benchmarkLabel: instrument.benchmarkLabel,
    linkedVehicleId: instrument.linkedVehicleId,
    benchmarkKey: instrument.benchmarkKey,
    isBenchmark: instrument.isBenchmark,
    description: instrument.description,
    notes: instrument.notes,
    createdAt: instrument.createdAt,
    updatedAt: instrument.updatedAt,
  };
}
