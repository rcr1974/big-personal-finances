import { z } from "zod";
import type { InstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import type { instrumentDividendSnapshots } from "@/infrastructure/persistence/drizzle/schema";
import {
  DividendEventSchema,
  SplitEventSchema,
  type DividendEvent,
  type SplitEvent,
} from "@/shared/contracts/dividends.contract";

export type InstrumentDividendSnapshotRow =
  typeof instrumentDividendSnapshots.$inferSelect;
export type NewInstrumentDividendSnapshotRow =
  typeof instrumentDividendSnapshots.$inferInsert;

const DividendsArraySchema = z.array(DividendEventSchema);
const SplitsArraySchema = z.array(SplitEventSchema);

function parseDividendsJson(raw: string): DividendEvent[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = DividendsArraySchema.safeParse(parsed);
    return validated.success ? validated.data : [];
  } catch {
    return [];
  }
}

function parseSplitsJson(raw: string): SplitEvent[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = SplitsArraySchema.safeParse(parsed);
    return validated.success ? validated.data : [];
  } catch {
    return [];
  }
}

export function mapRowToInstrumentDividendSnapshot(
  row: InstrumentDividendSnapshotRow,
): InstrumentDividendSnapshot {
  return {
    id: row.id,
    userId: row.userId,
    scope: row.scope,
    analysisInstrumentId: row.analysisInstrumentId,
    watchlistInstrumentId: row.watchlistInstrumentId,
    yahooTicker: row.yahooTicker,
    currency: row.currency,
    fromDate: row.fromDate,
    toDate: row.toDate,
    dividends: parseDividendsJson(row.dividendsJson),
    splits: parseSplitsJson(row.splitsJson),
    fetchedAt: row.fetchedAt,
    updatedAt: row.updatedAt,
  };
}

export function mapInstrumentDividendSnapshotToRow(
  userId: string,
  snapshot: InstrumentDividendSnapshot,
): NewInstrumentDividendSnapshotRow {
  return {
    id: snapshot.id,
    userId,
    scope: snapshot.scope,
    analysisInstrumentId: snapshot.analysisInstrumentId,
    watchlistInstrumentId: snapshot.watchlistInstrumentId,
    yahooTicker: snapshot.yahooTicker,
    currency: snapshot.currency,
    fromDate: snapshot.fromDate,
    toDate: snapshot.toDate,
    dividendsJson: JSON.stringify(snapshot.dividends),
    splitsJson: JSON.stringify(snapshot.splits),
    fetchedAt: snapshot.fetchedAt,
    updatedAt: snapshot.updatedAt,
  };
}
