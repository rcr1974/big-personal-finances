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
import type { MarketDataScope } from "@/shared/contracts/enums.contract";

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
    scope: MarketDataScope,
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
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<InstrumentXRaySnapshot | null> {
    const fkColumn =
      scope === "analysis"
        ? instrumentXraySnapshots.analysisInstrumentId
        : instrumentXraySnapshots.watchlistInstrumentId;

    const rows = await this.db
      .select()
      .from(instrumentXraySnapshots)
      .where(
        and(
          eq(instrumentXraySnapshots.userId, userId),
          eq(instrumentXraySnapshots.scope, scope),
          eq(fkColumn, instrumentId),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToInstrumentXRaySnapshot(row) : null;
  }

  async findByScopeAndInstrumentIds(
    userId: string,
    scope: MarketDataScope,
    instrumentIds: readonly string[],
  ): Promise<InstrumentXRaySnapshot[]> {
    const uniqueIds = [...new Set(instrumentIds)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const fkColumn =
      scope === "analysis"
        ? instrumentXraySnapshots.analysisInstrumentId
        : instrumentXraySnapshots.watchlistInstrumentId;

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

  async upsert(
    userId: string,
    snapshot: InstrumentXRaySnapshot,
  ): Promise<void> {
    const row = mapInstrumentXRaySnapshotToRow(userId, snapshot);
    const conflictTarget =
      snapshot.scope === "analysis"
        ? [
            instrumentXraySnapshots.userId,
            instrumentXraySnapshots.analysisInstrumentId,
          ]
        : [
            instrumentXraySnapshots.userId,
            instrumentXraySnapshots.watchlistInstrumentId,
          ];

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
          peHundredths: row.peHundredths,
          pbHundredths: row.pbHundredths,
          peCategoryHundredths: row.peCategoryHundredths,
          pbCategoryHundredths: row.pbCategoryHundredths,
          topHoldingsJson: row.topHoldingsJson,
          sectorWeightsJson: row.sectorWeightsJson,
          fetchedAt: row.fetchedAt,
          updatedAt: row.updatedAt,
        },
      });
  }

  async deleteByScopeAndInstrumentId(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<void> {
    const fkColumn =
      scope === "analysis"
        ? instrumentXraySnapshots.analysisInstrumentId
        : instrumentXraySnapshots.watchlistInstrumentId;

    await this.db
      .delete(instrumentXraySnapshots)
      .where(
        and(
          eq(instrumentXraySnapshots.userId, userId),
          eq(instrumentXraySnapshots.scope, scope),
          eq(fkColumn, instrumentId),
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
