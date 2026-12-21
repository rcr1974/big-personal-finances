import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type { instrumentAnnualReturns } from "@/infrastructure/persistence/drizzle/schema";

export type InstrumentAnnualReturnRow =
  typeof instrumentAnnualReturns.$inferSelect;
export type NewInstrumentAnnualReturnRow =
  typeof instrumentAnnualReturns.$inferInsert;

export function mapRowToInstrumentAnnualReturn(
  row: InstrumentAnnualReturnRow,
): InstrumentAnnualReturn {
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

export function mapInstrumentAnnualReturnToRow(
  userId: string,
  entry: InstrumentAnnualReturn,
): NewInstrumentAnnualReturnRow {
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
