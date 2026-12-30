import { z } from "zod";
import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import { httpLogger } from "@/infrastructure/http/logger";
import type { instrumentXraySnapshots } from "@/infrastructure/persistence/drizzle/schema";
import {
  MAX_XRAY_HOLDINGS,
  XRayHoldingSchema,
  XRaySectorWeightSchema,
  type XRayHolding,
  type XRaySectorWeight,
} from "@/shared/contracts/xray.contract";

export type InstrumentXRaySnapshotRow =
  typeof instrumentXraySnapshots.$inferSelect;
export type NewInstrumentXRaySnapshotRow =
  typeof instrumentXraySnapshots.$inferInsert;

const HoldingsArraySchema = z.array(XRayHoldingSchema).max(MAX_XRAY_HOLDINGS);
const SectorWeightsArraySchema = z.array(XRaySectorWeightSchema).max(11);

function parseHoldingsJson(raw: string, snapshotId: string): XRayHolding[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = HoldingsArraySchema.safeParse(parsed);
    if (!validated.success) {
      httpLogger.warn("corrupted_snapshot_json", {
        mapper: "instrument_xray",
        field: "topHoldingsJson",
        snapshotId,
        reason: "schema_validation_error",
      });
      return [];
    }
    return validated.data;
  } catch {
    httpLogger.warn("corrupted_snapshot_json", {
      mapper: "instrument_xray",
      field: "topHoldingsJson",
      snapshotId,
      reason: "json_parse_error",
    });
    return [];
  }
}

function parseSectorWeightsJson(
  raw: string,
  snapshotId: string,
): XRaySectorWeight[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = SectorWeightsArraySchema.safeParse(parsed);
    if (!validated.success) {
      httpLogger.warn("corrupted_snapshot_json", {
        mapper: "instrument_xray",
        field: "sectorWeightsJson",
        snapshotId,
        reason: "schema_validation_error",
      });
      return [];
    }
    return validated.data;
  } catch {
    httpLogger.warn("corrupted_snapshot_json", {
      mapper: "instrument_xray",
      field: "sectorWeightsJson",
      snapshotId,
      reason: "json_parse_error",
    });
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
    vehicleId: row.vehicleId,
    analysisInstrumentId: row.analysisInstrumentId,
    watchlistInstrumentId: row.watchlistInstrumentId,
    yahooTicker: row.yahooTicker,
    coverageStatus: row.coverageStatus,
    stockBps: row.stockBps,
    bondBps: row.bondBps,
    cashBps: row.cashBps,
    otherBps: row.otherBps,
    assetAllocationSource: row.assetAllocationSource,
    peHundredths: row.peHundredths,
    pbHundredths: row.pbHundredths,
    peCategoryHundredths: row.peCategoryHundredths,
    pbCategoryHundredths: row.pbCategoryHundredths,
    topHoldings: parseHoldingsJson(row.topHoldingsJson, row.id),
    sectorWeights: parseSectorWeightsJson(row.sectorWeightsJson, row.id),
    sectorWeightsSource: row.sectorWeightsSource,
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
    vehicleId: snapshot.vehicleId,
    analysisInstrumentId: snapshot.analysisInstrumentId,
    watchlistInstrumentId: snapshot.watchlistInstrumentId,
    yahooTicker: snapshot.yahooTicker,
    coverageStatus: snapshot.coverageStatus,
    stockBps: snapshot.stockBps,
    bondBps: snapshot.bondBps,
    cashBps: snapshot.cashBps,
    otherBps: snapshot.otherBps,
    assetAllocationSource: snapshot.assetAllocationSource,
    peHundredths: snapshot.peHundredths,
    pbHundredths: snapshot.pbHundredths,
    peCategoryHundredths: snapshot.peCategoryHundredths,
    pbCategoryHundredths: snapshot.pbCategoryHundredths,
    topHoldingsJson: JSON.stringify(snapshot.topHoldings),
    sectorWeightsJson: JSON.stringify(snapshot.sectorWeights),
    sectorWeightsSource: snapshot.sectorWeightsSource,
    fetchedAt: snapshot.fetchedAt,
    updatedAt: snapshot.updatedAt,
  };
}
