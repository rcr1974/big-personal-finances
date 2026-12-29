import { and, asc, eq, sql } from "drizzle-orm";
import type { StressTestAssumption } from "@/domain/entities/StressTestAssumption";
import type { StressTestAssumptionRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRowToStressTestAssumption,
  mapStressTestAssumptionToRow,
} from "@/infrastructure/persistence/drizzle/mappers/stress-test-assumption.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { stressTestAssumptions } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleStressTestAssumptionRepository
  implements StressTestAssumptionRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<StressTestAssumption[]> {
    const rows = await this.db
      .select()
      .from(stressTestAssumptions)
      .where(eq(stressTestAssumptions.userId, userId))
      .orderBy(asc(stressTestAssumptions.vehicleId));

    return rows.map(mapRowToStressTestAssumption);
  }

  async findByVehicleId(
    userId: string,
    vehicleId: string,
  ): Promise<StressTestAssumption | null> {
    const rows = await this.db
      .select()
      .from(stressTestAssumptions)
      .where(
        and(
          eq(stressTestAssumptions.userId, userId),
          eq(stressTestAssumptions.vehicleId, vehicleId),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToStressTestAssumption(row) : null;
  }

  async upsert(
    userId: string,
    assumption: StressTestAssumption,
  ): Promise<void> {
    const row = mapStressTestAssumptionToRow(userId, assumption);
    await this.db
      .insert(stressTestAssumptions)
      .values(row)
      .onConflictDoUpdate({
        target: [
          stressTestAssumptions.userId,
          stressTestAssumptions.vehicleId,
        ],
        set: {
          mode: row.mode,
          proxyKey: row.proxyKey,
          manualSensitivityBps: row.manualSensitivityBps,
          manualCrisisShockBps: row.manualCrisisShockBps,
          notes: row.notes,
          updatedAt: row.updatedAt,
        },
      });
  }

  async deleteByVehicleId(userId: string, vehicleId: string): Promise<void> {
    await this.db
      .delete(stressTestAssumptions)
      .where(
        and(
          eq(stressTestAssumptions.userId, userId),
          eq(stressTestAssumptions.vehicleId, vehicleId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(stressTestAssumptions)
      .where(eq(stressTestAssumptions.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly StressTestAssumption[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) =>
      mapStressTestAssumptionToRow(userId, item),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(stressTestAssumptions).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(stressTestAssumptions)
      .where(eq(stressTestAssumptions.userId, userId));

    return Number(rows[0]?.count ?? 0);
  }
}
