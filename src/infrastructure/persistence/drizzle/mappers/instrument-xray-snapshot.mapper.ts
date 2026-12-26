import { z } from "zod";
import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type { instrumentXraySnapshots } from "@/infrastructure/persistence/drizzle/schema";
import {
  XRayHoldingSchema,
  XRaySectorWeightSchema,
  type XRayHolding,
  type XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

export type InstrumentXRaySnapshotRow =
  typeof instrumentXraySnapshots.$inferSelect;
export type NewInstrumentXRaySnapshotRow =
  typeof instrumentXraySnapshots.$inferInsert;

const HoldingsArraySchema = z.array(XRayHoldingSchema);
const SectorWeightsArraySchema = z.array(XRaySectorWeightSchema);

function parseHoldingsJson(raw: string): XRayHolding[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = HoldingsArraySchema.safeParse(parsed);
    return validated.success ? validated.data : [];
  } catch {
    return [];
  }
}

function parseSectorWeightsJson(raw: string): XRaySectorWeight[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = SectorWeightsArraySchema.safeParse(parsed);
    return validated.success ? validated.data : [];
  } catch {
    return [];
  }
}

export function mapRowToInstrumentXRaySnapshot(
  row: InstrumentXRaySnapshotRow,
): InstrumentXRaySnapshot {
  return {
    id: row.id,
    userId: row.userId,
    scope: row.scope,
    analysisInstrumentId: row.analysisInstrumentId,
    watchlistInstrumentId: row.watchlistInstrumentId,
    yahooTicker: row.yahooTicker,
    coverageStatus: row.coverageStatus,
    stockBps: row.stockBps,
    bondBps: row.bondBps,
    cashBps: row.cashBps,
    otherBps: row.otherBps,
    peHundredths: row.peHundredths,
    pbHundredths: row.pbHundredths,
    peCategoryHundredths: row.peCategoryHundredths,
    pbCategoryHundredths: row.pbCategoryHundredths,
    topHoldings: parseHoldingsJson(row.topHoldingsJson),
    sectorWeights: parseSectorWeightsJson(row.sectorWeightsJson),
    fetchedAt: row.fetchedAt,
    updatedAt: row.updatedAt,
  };
}

export function mapInstrumentXRaySnapshotToRow(
  userId: string,
  snapshot: InstrumentXRaySnapshot,
): NewInstrumentXRaySnapshotRow {
  return {
    id: snapshot.id,
    userId,
    scope: snapshot.scope,
    analysisInstrumentId: snapshot.analysisInstrumentId,
    watchlistInstrumentId: snapshot.watchlistInstrumentId,
    yahooTicker: snapshot.yahooTicker,
    coverageStatus: snapshot.coverageStatus,
    stockBps: snapshot.stockBps,
    bondBps: snapshot.bondBps,
    cashBps: snapshot.cashBps,
    otherBps: snapshot.otherBps,
    peHundredths: snapshot.peHundredths,
    pbHundredths: snapshot.pbHundredths,
    peCategoryHundredths: snapshot.peCategoryHundredths,
    pbCategoryHundredths: snapshot.pbCategoryHundredths,
    topHoldingsJson: JSON.stringify(snapshot.topHoldings),
    sectorWeightsJson: JSON.stringify(snapshot.sectorWeights),
    fetchedAt: snapshot.fetchedAt,
    updatedAt: snapshot.updatedAt,
  };
}
