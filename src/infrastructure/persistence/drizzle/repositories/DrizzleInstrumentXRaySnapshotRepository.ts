import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { InstrumentXRaySnapshot } from "@/domain/entities/InstrumentXRaySnapshot";
import type { InstrumentXRaySnapshotRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapInstrumentXRaySnapshotToRow,
  mapRowToInstrumentXRaySnapshot,
} from "@/infrastructure/persistence/drizzle/mappers/instrument-xray-snapshot.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { instrumentXraySnapshots } from "@/infrastructure/persistence/drizzle/schema";
import type { XRaySnapshotScope } from "@/shared/contracts/enums.contract";

function resolveScopeFkColumn(scope: XRaySnapshotScope) {
  if (scope === "vehicle") {
    return instrumentXraySnapshots.vehicleId;
  }
  if (scope === "analysis") {
    return instrumentXraySnapshots.analysisInstrumentId;
  }
  return instrumentXraySnapshots.watchlistInstrumentId;
}

function resolveConflictTarget(scope: XRaySnapshotScope) {
  return [instrumentXraySnapshots.userId, resolveScopeFkColumn(scope)];
}

export class DrizzleInstrumentXRaySnapshotRepository
  implements InstrumentXRaySnapshotRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<InstrumentXRaySnapshot[]> {
    const rows = await this.db
      .select()
      .from(instrumentXraySnapshots)
      .where(eq(instrumentXraySnapshots.userId, userId))
      .orderBy(
        asc(instrumentXraySnapshots.scope),
        asc(instrumentXraySnapshots.id),
      );
    return rows.map(mapRowToInstrumentXRaySnapshot);
  }

  async findByScope(
    userId: string,
    scope: XRaySnapshotScope,
  ): Promise<InstrumentXRaySnapshot[]> {
    const rows = await this.db
      .select()
      .from(instrumentXraySnapshots)
      .where(
        and(
          eq(instrumentXraySnapshots.userId, userId),
          eq(instrumentXraySnapshots.scope, scope),
        ),
      )
      .orderBy(asc(instrumentXraySnapshots.id));
    return rows.map(mapRowToInstrumentXRaySnapshot);
  }

  async findByScopeAndInstrumentId(
    userId: string,
    scope: XRaySnapshotScope,
    targetId: string,
  ): Promise<InstrumentXRaySnapshot | null> {
    const fkColumn = resolveScopeFkColumn(scope);

    const rows = await this.db
      .select()
      .from(instrumentXraySnapshots)
      .where(
        and(
          eq(instrumentXraySnapshots.userId, userId),
          eq(instrumentXraySnapshots.scope, scope),
          eq(fkColumn, targetId),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToInstrumentXRaySnapshot(row) : null;
  }

  async findByScopeAndInstrumentIds(
    userId: string,
    scope: XRaySnapshotScope,
    targetIds: readonly string[],
  ): Promise<InstrumentXRaySnapshot[]> {
    const uniqueIds = [...new Set(targetIds)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const fkColumn = resolveScopeFkColumn(scope);

    const found: InstrumentXRaySnapshot[] = [];
    for (const batch of chunkArray(uniqueIds)) {
      const rows = await this.db
        .select()
        .from(instrumentXraySnapshots)
        .where(
          and(
            eq(instrumentXraySnapshots.userId, userId),
            eq(instrumentXraySnapshots.scope, scope),
            inArray(fkColumn, batch),
          ),
        );
      for (const row of rows) {
        found.push(mapRowToInstrumentXRaySnapshot(row));
      }
    }
    return found;
  }

  async findByVehicleId(
    userId: string,
    vehicleId: string,
  ): Promise<InstrumentXRaySnapshot | null> {
    return this.findByScopeAndInstrumentId(userId, "vehicle", vehicleId);
  }

  async findByVehicleIds(
    userId: string,
    vehicleIds: readonly string[],
  ): Promise<InstrumentXRaySnapshot[]> {
    return this.findByScopeAndInstrumentIds(userId, "vehicle", vehicleIds);
  }

  async upsert(
    userId: string,
    snapshot: InstrumentXRaySnapshot,
  ): Promise<void> {
    const row = mapInstrumentXRaySnapshotToRow(userId, snapshot);
    const conflictTarget = resolveConflictTarget(snapshot.scope);

    await this.db
      .insert(instrumentXraySnapshots)
      .values(row)
      .onConflictDoUpdate({
        target: conflictTarget,
        set: {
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
          topHoldingsJson: row.topHoldingsJson,
          sectorWeightsJson: row.sectorWeightsJson,
          sectorWeightsSource: row.sectorWeightsSource,
          fetchedAt: row.fetchedAt,
          updatedAt: row.updatedAt,
        },
      });
  }

  async deleteByScopeAndInstrumentId(
    userId: string,
    scope: XRaySnapshotScope,
    targetId: string,
  ): Promise<void> {
    const fkColumn = resolveScopeFkColumn(scope);

    await this.db
      .delete(instrumentXraySnapshots)
      .where(
        and(
          eq(instrumentXraySnapshots.userId, userId),
          eq(instrumentXraySnapshots.scope, scope),
          eq(fkColumn, targetId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(instrumentXraySnapshots)
      .where(eq(instrumentXraySnapshots.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly InstrumentXRaySnapshot[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) =>
      mapInstrumentXRaySnapshotToRow(userId, item),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(instrumentXraySnapshots).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(instrumentXraySnapshots)
      .where(eq(instrumentXraySnapshots.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
