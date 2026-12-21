import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { InstrumentAnnualReturn } from "@/domain/entities/InstrumentAnnualReturn";
import type {
  InstrumentAnnualReturnRepository,
  InstrumentAnnualReturnStats,
} from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapInstrumentAnnualReturnToRow,
  mapRowToInstrumentAnnualReturn,
} from "@/infrastructure/persistence/drizzle/mappers/instrument-annual-return.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { instrumentAnnualReturns } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleInstrumentAnnualReturnRepository
  implements InstrumentAnnualReturnRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<InstrumentAnnualReturn[]> {
    const rows = await this.db
      .select()
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.userId, userId))
      .orderBy(
        asc(instrumentAnnualReturns.instrumentId),
        asc(instrumentAnnualReturns.year),
      );

    return rows.map(mapRowToInstrumentAnnualReturn);
  }

  async findByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<InstrumentAnnualReturn[]> {
    const rows = await this.db
      .select()
      .from(instrumentAnnualReturns)
      .where(
        and(
          eq(instrumentAnnualReturns.userId, userId),
          eq(instrumentAnnualReturns.instrumentId, instrumentId),
        ),
      )
      .orderBy(asc(instrumentAnnualReturns.year));

    return rows.map(mapRowToInstrumentAnnualReturn);
  }

  async findByInstrumentAndYear(
    userId: string,
    instrumentId: string,
    year: number,
  ): Promise<InstrumentAnnualReturn | null> {
    const rows = await this.db
      .select()
      .from(instrumentAnnualReturns)
      .where(
        and(
          eq(instrumentAnnualReturns.userId, userId),
          eq(instrumentAnnualReturns.instrumentId, instrumentId),
          eq(instrumentAnnualReturns.year, year),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToInstrumentAnnualReturn(row) : null;
  }

  async getStatsByInstrument(
    userId: string,
  ): Promise<Map<string, InstrumentAnnualReturnStats>> {
    const rows = await this.db
      .select({
        instrumentId: instrumentAnnualReturns.instrumentId,
        count: sql<number>`COUNT(*)`,
        firstYear: sql<number | null>`MIN(${instrumentAnnualReturns.year})`,
        lastYear: sql<number | null>`MAX(${instrumentAnnualReturns.year})`,
      })
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.userId, userId))
      .groupBy(instrumentAnnualReturns.instrumentId);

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

  async upsert(userId: string, entry: InstrumentAnnualReturn): Promise<void> {
    await this.db
      .insert(instrumentAnnualReturns)
      .values(mapInstrumentAnnualReturnToRow(userId, entry))
      .onConflictDoUpdate({
        target: [
          instrumentAnnualReturns.userId,
          instrumentAnnualReturns.instrumentId,
          instrumentAnnualReturns.year,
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
    entries: readonly InstrumentAnnualReturn[],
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
      .delete(instrumentAnnualReturns)
      .where(
        and(
          eq(instrumentAnnualReturns.userId, userId),
          eq(instrumentAnnualReturns.instrumentId, instrumentId),
          eq(instrumentAnnualReturns.year, year),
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
        .delete(instrumentAnnualReturns)
        .where(
          and(
            eq(instrumentAnnualReturns.userId, userId),
            eq(instrumentAnnualReturns.instrumentId, instrumentId),
            inArray(instrumentAnnualReturns.year, batch),
          ),
        );
    }
  }

  async deleteByInstrument(
    userId: string,
    instrumentId: string,
  ): Promise<void> {
    await this.db
      .delete(instrumentAnnualReturns)
      .where(
        and(
          eq(instrumentAnnualReturns.userId, userId),
          eq(instrumentAnnualReturns.instrumentId, instrumentId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly InstrumentAnnualReturn[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((entry) =>
      mapInstrumentAnnualReturnToRow(userId, entry),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(instrumentAnnualReturns).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(instrumentAnnualReturns)
      .where(eq(instrumentAnnualReturns.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
