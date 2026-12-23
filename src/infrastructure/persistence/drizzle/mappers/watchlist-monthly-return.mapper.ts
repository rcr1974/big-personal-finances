import type { WatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import type { watchlistMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";

export type WatchlistMonthlyReturnRow =
  typeof watchlistMonthlyReturns.$inferSelect;
export type NewWatchlistMonthlyReturnRow =
  typeof watchlistMonthlyReturns.$inferInsert;

export function mapRowToWatchlistMonthlyReturn(
  row: WatchlistMonthlyReturnRow,
): WatchlistMonthlyReturn {
  return {
    id: row.id,
    userId: row.userId,
    instrumentId: row.instrumentId,
    yearMonth: row.yearMonth,
    closePrice: row.closePrice,
    returnBps: row.returnBps,
    source: row.source,
    updatedAt: row.updatedAt,
  };
}

export function mapWatchlistMonthlyReturnToRow(
  userId: string,
  entry: WatchlistMonthlyReturn,
): NewWatchlistMonthlyReturnRow {
  return {
    id: entry.id,
    userId,
    instrumentId: entry.instrumentId,
    yearMonth: entry.yearMonth,
    closePrice: entry.closePrice,
    returnBps: entry.returnBps,
    source: entry.source,
    updatedAt: entry.updatedAt,
  };
}
