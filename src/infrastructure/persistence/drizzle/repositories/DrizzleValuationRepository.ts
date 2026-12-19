import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { Valuation } from "@/domain/entities/Valuation";
import type { ValuationRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToValuation,
  mapValuationToRow,
} from "@/infrastructure/persistence/drizzle/mappers/valuation.mapper";
import { valuations } from "@/infrastructure/persistence/drizzle/schema";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";

export class DrizzleValuationRepository implements ValuationRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<Valuation[]> {
    const rows = await this.db
      .select()
      .from(valuations)
      .where(eq(valuations.userId, userId))
      .orderBy(asc(valuations.yearMonth), asc(valuations.vehicleId));

    return rows.map(mapRowToValuation);
  }

  async findByVehicle(userId: string, vehicleId: string): Promise<Valuation[]> {
    const rows = await this.db
      .select()
      .from(valuations)
      .where(
        and(eq(valuations.userId, userId), eq(valuations.vehicleId, vehicleId)),
      )
      .orderBy(desc(valuations.yearMonth));

    return rows.map(mapRowToValuation);
  }

  async findByVehicleAndMonth(
    userId: string,
    vehicleId: string,
    yearMonth: string,
  ): Promise<Valuation | null> {
    const rows = await this.db
      .select()
      .from(valuations)
      .where(
        and(
          eq(valuations.userId, userId),
          eq(valuations.vehicleId, vehicleId),
          eq(valuations.yearMonth, yearMonth),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToValuation(row) : null;
  }

  async findLatestByVehicle(
    userId: string,
    vehicleId: string,
  ): Promise<Valuation | null> {
    const rows = await this.db
      .select()
      .from(valuations)
      .where(
        and(eq(valuations.userId, userId), eq(valuations.vehicleId, vehicleId)),
      )
      .orderBy(desc(valuations.yearMonth))
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToValuation(row) : null;
  }

  async upsert(userId: string, valuation: Valuation): Promise<void> {
    await this.db
      .insert(valuations)
      .values(mapValuationToRow(userId, valuation))
      .onConflictDoUpdate({
        target: [valuations.userId, valuations.vehicleId, valuations.yearMonth],
        set: {
          totalValueCents: valuation.totalValueCents,
          infoUnits: valuation.infoUnits,
          infoUnitPriceCents: valuation.infoUnitPriceCents,
          updatedAt: valuation.updatedAt,
        },
      });
  }

  async deleteByVehicleAndMonth(
    userId: string,
    vehicleId: string,
    yearMonth: string,
  ): Promise<void> {
    await this.db
      .delete(valuations)
      .where(
        and(
          eq(valuations.userId, userId),
          eq(valuations.vehicleId, vehicleId),
          eq(valuations.yearMonth, yearMonth),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db.delete(valuations).where(eq(valuations.userId, userId));
  }

  async insertMany(userId: string, items: readonly Valuation[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((valuation) =>
      mapValuationToRow(userId, valuation),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(valuations).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(valuations)
      .where(eq(valuations.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
