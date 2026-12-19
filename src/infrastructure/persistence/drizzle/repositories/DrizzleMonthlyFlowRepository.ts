import { and, asc, eq, gt, lte, ne, sql } from "drizzle-orm";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { MonthlyFlowRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapMonthlyFlowToRow,
  mapRowToMonthlyFlow,
} from "@/infrastructure/persistence/drizzle/mappers/monthly-flow.mapper";
import { monthlyFlows } from "@/infrastructure/persistence/drizzle/schema";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import type { YearMonthString } from "@/shared/contracts/common.contract";

export class DrizzleMonthlyFlowRepository implements MonthlyFlowRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<MonthlyFlow[]> {
    const rows = await this.db
      .select()
      .from(monthlyFlows)
      .where(eq(monthlyFlows.userId, userId))
      .orderBy(asc(monthlyFlows.yearMonth), asc(monthlyFlows.accountId));

    return rows.map(mapRowToMonthlyFlow);
  }

  async findUpToMonth(
    userId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow[]> {
    const rows = await this.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          lte(monthlyFlows.yearMonth, yearMonth),
        ),
      )
      .orderBy(asc(monthlyFlows.yearMonth), asc(monthlyFlows.accountId));

    return rows.map(mapRowToMonthlyFlow);
  }

  async findByMonth(userId: string, yearMonth: string): Promise<MonthlyFlow[]> {
    const rows = await this.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          eq(monthlyFlows.yearMonth, yearMonth),
        ),
      )
      .orderBy(asc(monthlyFlows.accountId));

    return rows.map(mapRowToMonthlyFlow);
  }

  async findByAccount(
    userId: string,
    accountId: string,
  ): Promise<MonthlyFlow[]> {
    const rows = await this.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          eq(monthlyFlows.accountId, accountId),
        ),
      )
      .orderBy(asc(monthlyFlows.yearMonth));

    return rows.map(mapRowToMonthlyFlow);
  }

  async findByAccountAndMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow | null> {
    const rows = await this.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          eq(monthlyFlows.accountId, accountId),
          eq(monthlyFlows.yearMonth, yearMonth),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToMonthlyFlow(row) : null;
  }

  async findByAccountUpToMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<MonthlyFlow[]> {
    const rows = await this.db
      .select()
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          eq(monthlyFlows.accountId, accountId),
          lte(monthlyFlows.yearMonth, yearMonth),
        ),
      )
      .orderBy(asc(monthlyFlows.yearMonth));

    return rows.map(mapRowToMonthlyFlow);
  }

  async findLaterAdjustedMonths(
    userId: string,
    accountId: string,
    afterYearMonth: string,
  ): Promise<YearMonthString[]> {
    const rows = await this.db
      .select({ yearMonth: monthlyFlows.yearMonth })
      .from(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          eq(monthlyFlows.accountId, accountId),
          gt(monthlyFlows.yearMonth, afterYearMonth),
          ne(monthlyFlows.adjustmentCents, 0),
        ),
      )
      .orderBy(asc(monthlyFlows.yearMonth));

    return rows.map((row) => row.yearMonth);
  }

  async upsert(userId: string, flow: MonthlyFlow): Promise<void> {
    await this.db
      .insert(monthlyFlows)
      .values(mapMonthlyFlowToRow(userId, flow))
      .onConflictDoUpdate({
        target: [
          monthlyFlows.userId,
          monthlyFlows.accountId,
          monthlyFlows.yearMonth,
        ],
        set: {
          incomeCents: flow.incomeCents,
          expenseCents: flow.expenseCents,
          adjustmentCents: flow.adjustmentCents,
          isClosed: flow.isClosed,
          updatedAt: flow.updatedAt,
        },
      });
  }

  async deleteByAccount(userId: string, accountId: string): Promise<void> {
    await this.db
      .delete(monthlyFlows)
      .where(
        and(
          eq(monthlyFlows.userId, userId),
          eq(monthlyFlows.accountId, accountId),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db.delete(monthlyFlows).where(eq(monthlyFlows.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly MonthlyFlow[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((flow) => mapMonthlyFlowToRow(userId, flow));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(monthlyFlows).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(monthlyFlows)
      .where(eq(monthlyFlows.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
