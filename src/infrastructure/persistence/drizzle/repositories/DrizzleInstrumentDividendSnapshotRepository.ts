import { and, asc, eq, sql } from "drizzle-orm";
import type { InstrumentDividendSnapshot } from "@/domain/entities/InstrumentDividendSnapshot";
import type { InstrumentDividendSnapshotRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapInstrumentDividendSnapshotToRow,
  mapRowToInstrumentDividendSnapshot,
} from "@/infrastructure/persistence/drizzle/mappers/instrument-dividend-snapshot.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { instrumentDividendSnapshots } from "@/infrastructure/persistence/drizzle/schema";
import type { MarketDataScope } from "@/shared/contracts/enums.contract";

export class DrizzleInstrumentDividendSnapshotRepository
  implements InstrumentDividendSnapshotRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<InstrumentDividendSnapshot[]> {
    const rows = await this.db
      .select()
      .from(instrumentDividendSnapshots)
      .where(eq(instrumentDividendSnapshots.userId, userId))
      .orderBy(
        asc(instrumentDividendSnapshots.scope),
        asc(instrumentDividendSnapshots.id),
      );
    return rows.map(mapRowToInstrumentDividendSnapshot);
  }

  async findByScope(
    userId: string,
    scope: MarketDataScope,
  ): Promise<InstrumentDividendSnapshot[]> {
    const rows = await this.db
      .select()
      .from(instrumentDividendSnapshots)
      .where(
        and(
          eq(instrumentDividendSnapshots.userId, userId),
          eq(instrumentDividendSnapshots.scope, scope),
        ),
      )
      .orderBy(asc(instrumentDividendSnapshots.id));
    return rows.map(mapRowToInstrumentDividendSnapshot);
  }

  async findByScopeAndInstrumentId(
    userId: string,
    scope: MarketDataScope,
    instrumentId: string,
  ): Promise<InstrumentDividendSnapshot | null> {
    const fkColumn =
      scope === "analysis"
        ? instrumentDividendSnapshots.analysisInstrumentId
        : instrumentDividendSnapshots.watchlistInstrumentId;

    const rows = await this.db
      .select()
      .from(instrumentDividendSnapshots)
      .where(
        and(
          eq(instrumentDividendSnapshots.userId, userId),
          eq(instrumentDividendSnapshots.scope, scope),
          eq(fkColumn, instrumentId),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToInstrumentDividendSnapshot(row) : null;
  }

  async upsert(
    userId: string,
    snapshot: InstrumentDividendSnapshot,
  ): Promise<void> {
    const row = mapInstrumentDividendSnapshotToRow(userId, snapshot);
    const conflictTarget =
      snapshot.scope === "analysis"
        ? [
            instrumentDividendSnapshots.userId,
            instrumentDividendSnapshots.analysisInstrumentId,
          ]
        : [
            instrumentDividendSnapshots.userId,
            instrumentDividendSnapshots.watchlistInstrumentId,
          ];

    await this.db
      .insert(instrumentDividendSnapshots)
      .values(row)
      .onConflictDoUpdate({
        target: conflictTarget,
        set: {
          yahooTicker: row.yahooTicker,
          currency: row.currency,
          fromDate: row.fromDate,
          toDate: row.toDate,
          dividendsJson: row.dividendsJson,
          splitsJson: row.splitsJson,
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
        ? instrumentDividendSnapshots.analysisInstrumentId
        : instrumentDividendSnapshots.watchlistInstrumentId;

    await this.db
      .delete(instrumentDividendSnapshots)
      .where(
        and(
          eq(instrumentDividendSnapshots.userId, userId),
          eq(instrumentDividendSnapshots.scope, scope),
          eq(fkColumn, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(instrumentDividendSnapshots)
      .where(eq(instrumentDividendSnapshots.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly InstrumentDividendSnapshot[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) =>
      mapInstrumentDividendSnapshotToRow(userId, item),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(instrumentDividendSnapshots).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(instrumentDividendSnapshots)
      .where(eq(instrumentDividendSnapshots.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
