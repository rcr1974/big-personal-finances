import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type { instrumentMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";

export type InstrumentMonthlyReturnRow =
  typeof instrumentMonthlyReturns.$inferSelect;
export type NewInstrumentMonthlyReturnRow =
  typeof instrumentMonthlyReturns.$inferInsert;

export function mapRowToInstrumentMonthlyReturn(
  row: InstrumentMonthlyReturnRow,
): InstrumentMonthlyReturn {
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

export function mapInstrumentMonthlyReturnToRow(
  userId: string,
  entry: InstrumentMonthlyReturn,
): NewInstrumentMonthlyReturnRow {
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
