import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { WatchlistInstrument } from "@/domain/entities/WatchlistInstrument";
import type { WatchlistInstrumentRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToWatchlistInstrument,
  mapWatchlistInstrumentToRow,
} from "@/infrastructure/persistence/drizzle/mappers/watchlist-instrument.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { watchlistInstruments } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleWatchlistInstrumentRepository
  implements WatchlistInstrumentRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<WatchlistInstrument[]> {
    const rows = await this.db
      .select()
      .from(watchlistInstruments)
      .where(eq(watchlistInstruments.userId, userId))
      .orderBy(
        desc(watchlistInstruments.isBenchmark),
        sql`LOWER(${watchlistInstruments.name})`,
        asc(watchlistInstruments.id),
      );

    return rows.map(mapRowToWatchlistInstrument);
  }

  async findById(
    userId: string,
    id: string,
  ): Promise<WatchlistInstrument | null> {
    const rows = await this.db
      .select()
      .from(watchlistInstruments)
      .where(
        and(
          eq(watchlistInstruments.userId, userId),
          eq(watchlistInstruments.id, id),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToWatchlistInstrument(row) : null;
  }

  async findByIds(
    userId: string,
    ids: readonly string[],
  ): Promise<WatchlistInstrument[]> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const found: WatchlistInstrument[] = [];
    for (const batch of chunkArray(uniqueIds)) {
      const rows = await this.db
        .select()
        .from(watchlistInstruments)
        .where(
          and(
            eq(watchlistInstruments.userId, userId),
            inArray(watchlistInstruments.id, batch),
          ),
        );
      for (const row of rows) {
        found.push(mapRowToWatchlistInstrument(row));
      }
    }

    return found;
  }

  async findByBenchmarkKey(
    userId: string,
    benchmarkKey: string,
  ): Promise<WatchlistInstrument | null> {
    const rows = await this.db
      .select()
      .from(watchlistInstruments)
      .where(
        and(
          eq(watchlistInstruments.userId, userId),
          eq(watchlistInstruments.benchmarkKey, benchmarkKey),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToWatchlistInstrument(row) : null;
  }

  async save(userId: string, instrument: WatchlistInstrument): Promise<void> {
    await this.db
      .insert(watchlistInstruments)
      .values(mapWatchlistInstrumentToRow(userId, instrument));
  }

  async update(userId: string, instrument: WatchlistInstrument): Promise<void> {
    await this.db
      .update(watchlistInstruments)
      .set({
        name: instrument.name,
        isin: instrument.isin,
        ticker: instrument.ticker,
        yahooTicker: instrument.yahooTicker,
        morningstarId: instrument.morningstarId,
        type: instrument.type,
        assetManager: instrument.assetManager,
        category: instrument.category,
        aumMillions: instrument.aumMillions,
        aumCurrency: instrument.aumCurrency,
        dividendYieldBps: instrument.dividendYieldBps,
        terBps: instrument.terBps,
        benchmarkInstrumentId: instrument.benchmarkInstrumentId,
        benchmarkLabel: instrument.benchmarkLabel,
        linkedVehicleId: instrument.linkedVehicleId,
        description: instrument.description,
        notes: instrument.notes,
        updatedAt: instrument.updatedAt,
      })
      .where(
        and(
          eq(watchlistInstruments.userId, userId),
          eq(watchlistInstruments.id, instrument.id),
        ),
      );
  }

  async clearBenchmarkReferences(
    userId: string,
    benchmarkInstrumentId: string,
  ): Promise<void> {
    await this.db
      .update(watchlistInstruments)
      .set({ benchmarkInstrumentId: null })
      .where(
        and(
          eq(watchlistInstruments.userId, userId),
          eq(watchlistInstruments.benchmarkInstrumentId, benchmarkInstrumentId),
        ),
      );
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(watchlistInstruments)
      .where(
        and(
          eq(watchlistInstruments.userId, userId),
          eq(watchlistInstruments.id, id),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(watchlistInstruments)
      .where(eq(watchlistInstruments.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly WatchlistInstrument[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((instrument) =>
      mapWatchlistInstrumentToRow(userId, instrument),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(watchlistInstruments).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(watchlistInstruments)
      .where(eq(watchlistInstruments.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
