import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { AnalysisInstrument } from "@/domain/entities/AnalysisInstrument";
import type { AnalysisInstrumentRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapAnalysisInstrumentToRow,
  mapRowToAnalysisInstrument,
} from "@/infrastructure/persistence/drizzle/mappers/analysis-instrument.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { analysisInstruments } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleAnalysisInstrumentRepository
  implements AnalysisInstrumentRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<AnalysisInstrument[]> {
    const rows = await this.db
      .select()
      .from(analysisInstruments)
      .where(eq(analysisInstruments.userId, userId))
      .orderBy(
        desc(analysisInstruments.isBenchmark),
        sql`LOWER(${analysisInstruments.name})`,
        asc(analysisInstruments.id),
      );

    return rows.map(mapRowToAnalysisInstrument);
  }

  async findById(
    userId: string,
    id: string,
  ): Promise<AnalysisInstrument | null> {
    const rows = await this.db
      .select()
      .from(analysisInstruments)
      .where(
        and(
          eq(analysisInstruments.userId, userId),
          eq(analysisInstruments.id, id),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToAnalysisInstrument(row) : null;
  }

  async findByIds(
    userId: string,
    ids: readonly string[],
  ): Promise<AnalysisInstrument[]> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const found: AnalysisInstrument[] = [];
    for (const batch of chunkArray(uniqueIds)) {
      const rows = await this.db
        .select()
        .from(analysisInstruments)
        .where(
          and(
            eq(analysisInstruments.userId, userId),
            inArray(analysisInstruments.id, batch),
          ),
        );
      for (const row of rows) {
        found.push(mapRowToAnalysisInstrument(row));
      }
    }

    return found;
  }

  async findByBenchmarkKey(
    userId: string,
    benchmarkKey: string,
  ): Promise<AnalysisInstrument | null> {
    const rows = await this.db
      .select()
      .from(analysisInstruments)
      .where(
        and(
          eq(analysisInstruments.userId, userId),
          eq(analysisInstruments.benchmarkKey, benchmarkKey),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToAnalysisInstrument(row) : null;
  }

  async findByLinkedVehicleId(
    userId: string,
    linkedVehicleId: string,
  ): Promise<AnalysisInstrument | null> {
    const rows = await this.db
      .select()
      .from(analysisInstruments)
      .where(
        and(
          eq(analysisInstruments.userId, userId),
          eq(analysisInstruments.linkedVehicleId, linkedVehicleId),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToAnalysisInstrument(row) : null;
  }

  async save(userId: string, instrument: AnalysisInstrument): Promise<void> {
    await this.db
      .insert(analysisInstruments)
      .values(mapAnalysisInstrumentToRow(userId, instrument));
  }

  async update(userId: string, instrument: AnalysisInstrument): Promise<void> {
    await this.db
      .update(analysisInstruments)
      .set({
        name: instrument.name,
        isinOrTicker: instrument.isinOrTicker,
        yahooTicker: instrument.yahooTicker,
        type: instrument.type,
        linkedVehicleId: instrument.linkedVehicleId,
        notes: instrument.notes,
        updatedAt: instrument.updatedAt,
      })
      .where(
        and(
          eq(analysisInstruments.userId, userId),
          eq(analysisInstruments.id, instrument.id),
        ),
      );
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(analysisInstruments)
      .where(
        and(
          eq(analysisInstruments.userId, userId),
          eq(analysisInstruments.id, id),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(analysisInstruments)
      .where(eq(analysisInstruments.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly AnalysisInstrument[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((instrument) =>
      mapAnalysisInstrumentToRow(userId, instrument),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(analysisInstruments).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(analysisInstruments)
      .where(eq(analysisInstruments.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
