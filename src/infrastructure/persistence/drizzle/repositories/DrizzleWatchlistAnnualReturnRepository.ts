import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { WatchlistAnnualReturn } from "@/domain/entities/WatchlistAnnualReturn";
import type {
  InstrumentAnnualReturnStats,
  WatchlistAnnualReturnRepository,
} from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToWatchlistAnnualReturn,
  mapWatchlistAnnualReturnToRow,
} from "@/infrastructure/persistence/drizzle/mappers/watchlist-annual-return.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { watchlistAnnualReturns } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleWatchlistAnnualReturnRepository
  implements WatchlistAnnualReturnRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<WatchlistAnnualReturn[]> {
    const rows = await this.db
      .select()
      .from(watchlistAnnualReturns)
      .where(eq(watchlistAnnualReturns.userId, userId))
      .orderBy(
        asc(watchlistAnnualReturns.instrumentId),
        asc(watchlistAnnualReturns.year),
      );

    return rows.map(mapRowToWatchlistAnnualReturn);
  }

  async findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistAnnualReturn[]> {
    const rows = await this.db
      .select()
      .from(watchlistAnnualReturns)
      .where(
        and(
          eq(watchlistAnnualReturns.userId, userId),
          eq(watchlistAnnualReturns.instrumentId, instrumentId),
        ),
      )
      .orderBy(asc(watchlistAnnualReturns.year));

    return rows.map(mapRowToWatchlistAnnualReturn);
  }

  async findByInstrumentAndYear(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<WatchlistAnnualReturn | null> {
    const rows = await this.db
      .select()
      .from(watchlistAnnualReturns)
      .where(
        and(
          eq(watchlistAnnualReturns.userId, userId),
          eq(watchlistAnnualReturns.instrumentId, instrumentId),
          eq(watchlistAnnualReturns.year, year),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToWatchlistAnnualReturn(row) : null;
  }

  async getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentAnnualReturnStats>> {
    const rows = await this.db
      .select({
        instrumentId: watchlistAnnualReturns.instrumentId,
        count: sql<number>`COUNT(*)`,
        firstYear: sql<number | null>`MIN(${watchlistAnnualReturns.year})`,
        lastYear: sql<number | null>`MAX(${watchlistAnnualReturns.year})`,
      })
      .from(watchlistAnnualReturns)
      .where(eq(watchlistAnnualReturns.userId, userId))
      .groupBy(watchlistAnnualReturns.instrumentId);

    const result = new Map<string, InstrumentAnnualReturnStats>();
    for (const row of rows) {
      result.set(row.instrumentId, {
        instrumentId: row.instrumentId,
        count: Number(row.count),
        firstYear: row.firstYear !== null ? Number(row.firstYear) : null,
        lastYear: row.lastYear !== null ? Number(row.lastYear) : null,
      });
    }

    return result;
  }

  async upsert(userId: string, entry: WatchlistAnnualReturn): Promise<void> {
    await this.db
      .insert(watchlistAnnualReturns)
      .values(mapWatchlistAnnualReturnToRow(userId, entry))
      .onConflictDoUpdate({
        target: [
          watchlistAnnualReturns.userId,
          watchlistAnnualReturns.instrumentId,
          watchlistAnnualReturns.year,
        ],
        set: {
          returnBps: entry.returnBps,
          source: entry.source,
          updatedAt: entry.updatedAt,
        },
      });
  }

  async upsertMany(
    userId: string,
    entries: readonly WatchlistAnnualReturn[],
  ): Promise<void> {
    for (const entry of entries) {
      await this.upsert(userId, entry);
    }
  }

  async deleteByInstrumentAndYear(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<void> {
    await this.db
      .delete(watchlistAnnualReturns)
      .where(
        and(
          eq(watchlistAnnualReturns.userId, userId),
          eq(watchlistAnnualReturns.instrumentId, instrumentId),
          eq(watchlistAnnualReturns.year, year),
        ),
      );
  }

  async deleteByInstrumentAndYears(
    userId: string,
    instrumentId: string,
    years: readonly number[],
  ): Promise<void> {
    const uniqueYears = [...new Set(years)];
    if (uniqueYears.length === 0) {
      return;
    }

    for (const batch of chunkArray(uniqueYears)) {
      await this.db
        .delete(watchlistAnnualReturns)
        .where(
          and(
            eq(watchlistAnnualReturns.userId, userId),
            eq(watchlistAnnualReturns.instrumentId, instrumentId),
            inArray(watchlistAnnualReturns.year, batch),
          ),
        );
    }
  }

  async deleteByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<void> {
    await this.db
      .delete(watchlistAnnualReturns)
      .where(
        and(
          eq(watchlistAnnualReturns.userId, userId),
          eq(watchlistAnnualReturns.instrumentId, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(watchlistAnnualReturns)
      .where(eq(watchlistAnnualReturns.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly WatchlistAnnualReturn[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((entry) =>
      mapWatchlistAnnualReturnToRow(userId, entry),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(watchlistAnnualReturns).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(watchlistAnnualReturns)
      .where(eq(watchlistAnnualReturns.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
