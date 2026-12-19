import { and, asc, eq, sql } from "drizzle-orm";
import type { AnnualGoal } from "@/domain/entities/AnnualGoal";
import type { AnnualGoalRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapGoalToRow,
  mapRowToGoal,
} from "@/infrastructure/persistence/drizzle/mappers/goal.mapper";
import { annualGoals } from "@/infrastructure/persistence/drizzle/schema";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";

export class DrizzleAnnualGoalRepository implements AnnualGoalRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<AnnualGoal[]> {
    const rows = await this.db
      .select()
      .from(annualGoals)
      .where(eq(annualGoals.userId, userId))
      .orderBy(
        asc(annualGoals.year),
        asc(annualGoals.createdAt),
        asc(annualGoals.id),
      );

    return rows.map(mapRowToGoal);
  }

  async findByYear(userId: string, year: number): Promise<AnnualGoal[]> {
    const rows = await this.db
      .select()
      .from(annualGoals)
      .where(and(eq(annualGoals.userId, userId), eq(annualGoals.year, year)))
      .orderBy(asc(annualGoals.createdAt), asc(annualGoals.id));

    return rows.map(mapRowToGoal);
  }

  async findById(userId: string, id: string): Promise<AnnualGoal | null> {
    const rows = await this.db
      .select()
      .from(annualGoals)
      .where(and(eq(annualGoals.userId, userId), eq(annualGoals.id, id)))
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToGoal(row) : null;
  }

  async save(userId: string, goal: AnnualGoal): Promise<void> {
    await this.db.insert(annualGoals).values(mapGoalToRow(userId, goal));
  }

  async update(userId: string, goal: AnnualGoal): Promise<void> {
    await this.db
      .update(annualGoals)
      .set({
        year: goal.year,
        name: goal.name,
        type: goal.type,
        scope: goal.scope,
        scopeIdsJson: JSON.stringify(goal.scopeIds),
        targetCents: goal.targetCents,
        priorAccumulatedCents: goal.priorAccumulatedCents,
        updatedAt: goal.updatedAt,
      })
      .where(and(eq(annualGoals.userId, userId), eq(annualGoals.id, goal.id)));
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(annualGoals)
      .where(and(eq(annualGoals.userId, userId), eq(annualGoals.id, id)));
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db.delete(annualGoals).where(eq(annualGoals.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly AnnualGoal[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((goal) => mapGoalToRow(userId, goal));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(annualGoals).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(annualGoals)
      .where(eq(annualGoals.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
