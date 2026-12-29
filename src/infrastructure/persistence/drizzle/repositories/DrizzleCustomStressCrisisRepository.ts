import { and, asc, eq, sql } from "drizzle-orm";
import type { CustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import type { CustomStressCrisisRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapCustomStressCrisisToRow,
  mapRowToCustomStressCrisis,
} from "@/infrastructure/persistence/drizzle/mappers/custom-stress-crisis.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { stressTestCustomCrises } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleCustomStressCrisisRepository
  implements CustomStressCrisisRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<CustomStressCrisis[]> {
    const rows = await this.db
      .select()
      .from(stressTestCustomCrises)
      .where(eq(stressTestCustomCrises.userId, userId))
      .orderBy(
        asc(stressTestCustomCrises.peakMonth),
        asc(stressTestCustomCrises.id),
      );

    return rows.map(mapRowToCustomStressCrisis);
  }

  async findById(
    userId: string,
    id: string,
  ): Promise<CustomStressCrisis | null> {
    const rows = await this.db
      .select()
      .from(stressTestCustomCrises)
      .where(
        and(
          eq(stressTestCustomCrises.userId, userId),
          eq(stressTestCustomCrises.id, id),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToCustomStressCrisis(row) : null;
  }

  async save(userId: string, crisis: CustomStressCrisis): Promise<void> {
    await this.db
      .insert(stressTestCustomCrises)
      .values(mapCustomStressCrisisToRow(userId, crisis));
  }

  async update(userId: string, crisis: CustomStressCrisis): Promise<void> {
    await this.db
      .update(stressTestCustomCrises)
      .set({
        name: crisis.name,
        peakMonth: crisis.peakMonth,
        troughMonth: crisis.troughMonth,
        recoveryMonths: crisis.recoveryMonths,
        msciWorldDrawdownBps: crisis.msciWorldDrawdownBps,
        balanced6040DrawdownBps: crisis.balanced6040DrawdownBps,
        bondEurDrawdownBps: crisis.bondEurDrawdownBps,
        cashEurDrawdownBps: crisis.cashEurDrawdownBps,
        goldEurDrawdownBps: crisis.goldEurDrawdownBps,
        alternativesDrawdownBps: crisis.alternativesDrawdownBps,
        description: crisis.description,
        updatedAt: crisis.updatedAt,
      })
      .where(
        and(
          eq(stressTestCustomCrises.userId, userId),
          eq(stressTestCustomCrises.id, crisis.id),
        ),
      );
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(stressTestCustomCrises)
      .where(
        and(
          eq(stressTestCustomCrises.userId, userId),
          eq(stressTestCustomCrises.id, id),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(stressTestCustomCrises)
      .where(eq(stressTestCustomCrises.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly CustomStressCrisis[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) => mapCustomStressCrisisToRow(userId, item));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(stressTestCustomCrises).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(stressTestCustomCrises)
      .where(eq(stressTestCustomCrises.userId, userId));

    return Number(rows[0]?.count ?? 0);
  }
}
