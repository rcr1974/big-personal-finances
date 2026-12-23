import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { WatchlistMonthlyReturn } from "@/domain/entities/WatchlistMonthlyReturn";
import type {
  InstrumentMonthlyReturnStats,
  WatchlistMonthlyReturnRepository,
} from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToWatchlistMonthlyReturn,
  mapWatchlistMonthlyReturnToRow,
} from "@/infrastructure/persistence/drizzle/mappers/watchlist-monthly-return.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { watchlistMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";

function extractYearFromYearMonth(yearMonth: string | null): number | null {
  if (yearMonth === null || yearMonth.length < 4) {
    return null;
  }
  const year = Number.parseInt(yearMonth.slice(0, 4), 10);
  return Number.isSafeInteger(year) ? year : null;
}

export class DrizzleWatchlistMonthlyReturnRepository
  implements WatchlistMonthlyReturnRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<WatchlistMonthlyReturn[]> {
    const rows = await this.db
      .select()
      .from(watchlistMonthlyReturns)
      .where(eq(watchlistMonthlyReturns.userId, userId))
      .orderBy(
        asc(watchlistMonthlyReturns.instrumentId),
        asc(watchlistMonthlyReturns.yearMonth),
      );

    return rows.map(mapRowToWatchlistMonthlyReturn);
  }

  async findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<WatchlistMonthlyReturn[]> {
    const rows = await this.db
      .select()
      .from(watchlistMonthlyReturns)
      .where(
        and(
          eq(watchlistMonthlyReturns.userId, userId),
          eq(watchlistMonthlyReturns.instrumentId, instrumentId),
        ),
      )
      .orderBy(asc(watchlistMonthlyReturns.yearMonth));

    return rows.map(mapRowToWatchlistMonthlyReturn);
  }

  async findByInstrumentAndYearMonth(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<WatchlistMonthlyReturn | null> {
    const rows = await this.db
      .select()
      .from(watchlistMonthlyReturns)
      .where(
        and(
          eq(watchlistMonthlyReturns.userId, userId),
          eq(watchlistMonthlyReturns.instrumentId, instrumentId),
          eq(watchlistMonthlyReturns.yearMonth, yearMonth),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToWatchlistMonthlyReturn(row) : null;
  }

  async getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentMonthlyReturnStats>> {
    const rows = await this.db
      .select({
        instrumentId: watchlistMonthlyReturns.instrumentId,
        count: sql<number>`COUNT(*)`,
        firstYearMonth: sql<string | null>`MIN(${watchlistMonthlyReturns.yearMonth})`,
        lastYearMonth: sql<string | null>`MAX(${watchlistMonthlyReturns.yearMonth})`,
      })
      .from(watchlistMonthlyReturns)
      .where(eq(watchlistMonthlyReturns.userId, userId))
      .groupBy(watchlistMonthlyReturns.instrumentId);

    const result = new Map<string, InstrumentMonthlyReturnStats>();
    for (const row of rows) {
      result.set(row.instrumentId, {
        instrumentId: row.instrumentId,
        count: Number(row.count),
        firstYear: extractYearFromYearMonth(row.firstYearMonth),
        lastYear: extractYearFromYearMonth(row.lastYearMonth),
      });
    }

    return result;
  }

  async upsert(userId: string, entry: WatchlistMonthlyReturn): Promise<void> {
    await this.db
      .insert(watchlistMonthlyReturns)
      .values(mapWatchlistMonthlyReturnToRow(userId, entry))
      .onConflictDoUpdate({
        target: [
          watchlistMonthlyReturns.userId,
          watchlistMonthlyReturns.instrumentId,
          watchlistMonthlyReturns.yearMonth,
        ],
        set: {
          closePrice: entry.closePrice,
          returnBps: entry.returnBps,
          source: entry.source,
          updatedAt: entry.updatedAt,
        },
      });
  }

  async upsertMany(
    userId: string,
    entries: readonly WatchlistMonthlyReturn[],
  ): Promise<void> {
    for (const entry of entries) {
      await this.upsert(userId, entry);
    }
  }

  async deleteByInstrumentAndYearMonth(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<void> {
    await this.db
      .delete(watchlistMonthlyReturns)
      .where(
        and(
          eq(watchlistMonthlyReturns.userId, userId),
          eq(watchlistMonthlyReturns.instrumentId, instrumentId),
          eq(watchlistMonthlyReturns.yearMonth, yearMonth),
        ),
      );
  }

  async deleteByInstrumentAndYearMonths(
    userId: string,
    instrumentId: string,
    yearMonths: readonly string[],
  ): Promise<void> {
    const uniqueYearMonths = [...new Set(yearMonths)];
    if (uniqueYearMonths.length === 0) {
      return;
    }

    for (const batch of chunkArray(uniqueYearMonths)) {
      await this.db
        .delete(watchlistMonthlyReturns)
        .where(
          and(
            eq(watchlistMonthlyReturns.userId, userId),
            eq(watchlistMonthlyReturns.instrumentId, instrumentId),
            inArray(watchlistMonthlyReturns.yearMonth, batch),
          ),
        );
    }
  }

  async deleteByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<void> {
    await this.db
      .delete(watchlistMonthlyReturns)
      .where(
        and(
          eq(watchlistMonthlyReturns.userId, userId),
          eq(watchlistMonthlyReturns.instrumentId, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(watchlistMonthlyReturns)
      .where(eq(watchlistMonthlyReturns.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly WatchlistMonthlyReturn[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((entry) =>
      mapWatchlistMonthlyReturnToRow(userId, entry),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(watchlistMonthlyReturns).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(watchlistMonthlyReturns)
      .where(eq(watchlistMonthlyReturns.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
