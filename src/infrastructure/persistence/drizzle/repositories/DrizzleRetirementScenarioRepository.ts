import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { RetirementScenario } from "@/domain/entities/RetirementScenario";
import type { RetirementScenarioRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapRetirementScenarioToRow,
  mapRowToRetirementScenario,
} from "@/infrastructure/persistence/drizzle/mappers/retirement-scenario.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import { retirementScenarios } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleRetirementScenarioRepository
  implements RetirementScenarioRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<RetirementScenario[]> {
    const rows = await this.db
      .select()
      .from(retirementScenarios)
      .where(eq(retirementScenarios.userId, userId))
      .orderBy(
        desc(retirementScenarios.isDefault),
        desc(retirementScenarios.updatedAt),
        asc(retirementScenarios.id),
      );

    return rows.map(mapRowToRetirementScenario);
  }

  async findById(
    userId: string,
    id: string,
  ): Promise<RetirementScenario | null> {
    const rows = await this.db
      .select()
      .from(retirementScenarios)
      .where(
        and(
          eq(retirementScenarios.userId, userId),
          eq(retirementScenarios.id, id),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToRetirementScenario(row) : null;
  }

  async save(userId: string, scenario: RetirementScenario): Promise<void> {
    await this.db
      .insert(retirementScenarios)
      .values(mapRetirementScenarioToRow(userId, scenario));
  }

  async update(userId: string, scenario: RetirementScenario): Promise<void> {
    const row = mapRetirementScenarioToRow(userId, scenario);
    await this.db
      .update(retirementScenarios)
      .set({
        name: row.name,
        isDefault: row.isDefault,
        currentAge: row.currentAge,
        targetRetirementAge: row.targetRetirementAge,
        horizonAge: row.horizonAge,
        initialLiquidCapitalCents: row.initialLiquidCapitalCents,
        includeIlliquidAssets: row.includeIlliquidAssets,
        monthlyContributionCents: row.monthlyContributionCents,
        monthlyRetirementExpenseCents: row.monthlyRetirementExpenseCents,
        publicPensionMonthlyNetCents: row.publicPensionMonthlyNetCents,
        publicPensionStartAge: row.publicPensionStartAge,
        marketProfile: row.marketProfile,
        customRealReturnBps: row.customRealReturnBps,
        withdrawalTaxRateBps: row.withdrawalTaxRateBps,
        referenceInflationBps: row.referenceInflationBps,
        eventsJson: row.eventsJson,
        updatedAt: row.updatedAt,
      })
      .where(
        and(
          eq(retirementScenarios.userId, userId),
          eq(retirementScenarios.id, scenario.id),
        ),
      );
  }

  async clearDefaultByUser(
    userId: string,
    excludeId?: string,
  ): Promise<void> {
    const condition =
      excludeId !== undefined
        ? and(
            eq(retirementScenarios.userId, userId),
            ne(retirementScenarios.id, excludeId),
          )
        : eq(retirementScenarios.userId, userId);

    await this.db
      .update(retirementScenarios)
      .set({ isDefault: false })
      .where(condition);
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(retirementScenarios)
      .where(
        and(
          eq(retirementScenarios.userId, userId),
          eq(retirementScenarios.id, id),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(retirementScenarios)
      .where(eq(retirementScenarios.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly RetirementScenario[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((item) => mapRetirementScenarioToRow(userId, item));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(retirementScenarios).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(retirementScenarios)
      .where(eq(retirementScenarios.userId, userId));

    return Number(rows[0]?.count ?? 0);
  }
}
