import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { InstrumentMonthlyReturn } from "@/domain/entities/InstrumentMonthlyReturn";
import type {
  InstrumentMonthlyReturnRepository,
  InstrumentMonthlyReturnStats,
} from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapInstrumentMonthlyReturnToRow,
  mapRowToInstrumentMonthlyReturn,
} from "@/infrastructure/persistence/drizzle/mappers/instrument-monthly-return.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { instrumentMonthlyReturns } from "@/infrastructure/persistence/drizzle/schema";

function extractYearFromYearMonth(yearMonth: string | null): number | null {
  if (yearMonth === null || yearMonth.length < 4) {
    return null;
  }
  const year = Number.parseInt(yearMonth.slice(0, 4), 10);
  return Number.isSafeInteger(year) ? year : null;
}

export class DrizzleInstrumentMonthlyReturnRepository
  implements InstrumentMonthlyReturnRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<InstrumentMonthlyReturn[]> {
    const rows = await this.db
      .select()
      .from(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.userId, userId))
      .orderBy(
        asc(instrumentMonthlyReturns.instrumentId),
        asc(instrumentMonthlyReturns.yearMonth),
      );

    return rows.map(mapRowToInstrumentMonthlyReturn);
  }

  async findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<InstrumentMonthlyReturn[]> {
    const rows = await this.db
      .select()
      .from(instrumentMonthlyReturns)
      .where(
        and(
          eq(instrumentMonthlyReturns.userId, userId),
          eq(instrumentMonthlyReturns.instrumentId, instrumentId),
        ),
      )
      .orderBy(asc(instrumentMonthlyReturns.yearMonth));

    return rows.map(mapRowToInstrumentMonthlyReturn);
  }

  async findByInstrumentAndYearMonth(
    userId: string,
    instrumentId: string,
    yearMonth: string,
  ): Promise<InstrumentMonthlyReturn | null> {
    const rows = await this.db
      .select()
      .from(instrumentMonthlyReturns)
      .where(
        and(
          eq(instrumentMonthlyReturns.userId, userId),
          eq(instrumentMonthlyReturns.instrumentId, instrumentId),
          eq(instrumentMonthlyReturns.yearMonth, yearMonth),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToInstrumentMonthlyReturn(row) : null;
  }

  async getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentMonthlyReturnStats>> {
    const rows = await this.db
      .select({
        instrumentId: instrumentMonthlyReturns.instrumentId,
        count: sql<number>`COUNT(*)`,
        firstYearMonth: sql<string | null>`MIN(${instrumentMonthlyReturns.yearMonth})`,
        lastYearMonth: sql<string | null>`MAX(${instrumentMonthlyReturns.yearMonth})`,
      })
      .from(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.userId, userId))
      .groupBy(instrumentMonthlyReturns.instrumentId);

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

  async upsert(userId: string, entry: InstrumentMonthlyReturn): Promise<void> {
    await this.db
      .insert(instrumentMonthlyReturns)
      .values(mapInstrumentMonthlyReturnToRow(userId, entry))
      .onConflictDoUpdate({
        target: [
          instrumentMonthlyReturns.userId,
          instrumentMonthlyReturns.instrumentId,
          instrumentMonthlyReturns.yearMonth,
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
    entries: readonly InstrumentMonthlyReturn[],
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
      .delete(instrumentMonthlyReturns)
      .where(
        and(
          eq(instrumentMonthlyReturns.userId, userId),
          eq(instrumentMonthlyReturns.instrumentId, instrumentId),
          eq(instrumentMonthlyReturns.yearMonth, yearMonth),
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
        .delete(instrumentMonthlyReturns)
        .where(
          and(
            eq(instrumentMonthlyReturns.userId, userId),
            eq(instrumentMonthlyReturns.instrumentId, instrumentId),
            inArray(instrumentMonthlyReturns.yearMonth, batch),
          ),
        );
    }
  }

  async deleteByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<void> {
    await this.db
      .delete(instrumentMonthlyReturns)
      .where(
        and(
          eq(instrumentMonthlyReturns.userId, userId),
          eq(instrumentMonthlyReturns.instrumentId, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly InstrumentMonthlyReturn[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((entry) =>
      mapInstrumentMonthlyReturnToRow(userId, entry),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(instrumentMonthlyReturns).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(instrumentMonthlyReturns)
      .where(eq(instrumentMonthlyReturns.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
