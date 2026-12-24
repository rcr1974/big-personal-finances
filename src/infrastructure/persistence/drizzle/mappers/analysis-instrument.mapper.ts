import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { analysisInstruments } from "@/infrastructure/persistence/drizzle/schema";

export type AnalysisInstrumentRow = typeof analysisInstruments.$inferSelect;
export type NewAnalysisInstrumentRow = typeof analysisInstruments.$inferInsert;

export function mapRowToAnalysisInstrument(
  row: AnalysisInstrumentRow,
): AnalysisInstrument {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    isinOrTicker: row.isinOrTicker,
    yahooTicker: row.yahooTicker,
    type: row.type,
    linkedVehicleId: row.linkedVehicleId,
    benchmarkKey: row.benchmarkKey,
    isBenchmark: row.isBenchmark,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapAnalysisInstrumentToRow(
  userId: string,
  instrument: AnalysisInstrument,
): NewAnalysisInstrumentRow {
  return {
    id: instrument.id,
    userId,
    name: instrument.name,
    isinOrTicker: instrument.isinOrTicker,
    yahooTicker: instrument.yahooTicker,
    type: instrument.type,
    linkedVehicleId: instrument.linkedVehicleId,
    benchmarkKey: instrument.benchmarkKey,
    isBenchmark: instrument.isBenchmark,
    notes: instrument.notes,
    createdAt: instrument.createdAt,
    updatedAt: instrument.updatedAt,
  };
}
