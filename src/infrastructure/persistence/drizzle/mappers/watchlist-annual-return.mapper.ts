import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import type { watchlistAnnualReturns } from "@/infrastructure/persistence/drizzle/schema";

export type WatchlistAnnualReturnRow =
  typeof watchlistAnnualReturns.$inferSelect;
export type NewWatchlistAnnualReturnRow =
  typeof watchlistAnnualReturns.$inferInsert;

export function mapRowToWatchlistAnnualReturn(
  row: WatchlistAnnualReturnRow,
): WatchlistAnnualReturn {
  return {
    id: row.id,
    userId: row.userId,
    instrumentId: row.instrumentId,
    year: row.year,
    returnBps: row.returnBps,
    source: row.source,
    updatedAt: row.updatedAt,
  };
}

export function mapWatchlistAnnualReturnToRow(
  userId: string,
  entry: WatchlistAnnualReturn,
): NewWatchlistAnnualReturnRow {
  return {
    id: entry.id,
    userId,
    instrumentId: entry.instrumentId,
    year: entry.year,
    returnBps: entry.returnBps,
    source: entry.source,
    updatedAt: entry.updatedAt,
  };
}
