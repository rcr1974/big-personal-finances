import { and, asc, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Account } from "@/domain/entities/Account";
import { NotFoundError } from "@/domain/errors/DomainError";
import type { AccountRepository } from "@/domain/ports/repositories";
import { Money } from "@/domain/value-objects/Money";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapAccountToRow,
  mapRowToAccount,
} from "@/infrastructure/persistence/drizzle/mappers/account.mapper";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";
import {
  accounts,
  capitalTransactions,
  monthlyFlows,
} from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleAccountRepository implements AccountRepository {
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(
    userId: string,
    options?: { includeArchived?: boolean },
  ): Promise<Account[]> {
    const includeArchived = options?.includeArchived ?? false;
    const whereClause = includeArchived
      ? eq(accounts.userId, userId)
      : and(eq(accounts.userId, userId), isNull(accounts.archivedAt));

    const rows = await this.db
      .select()
      .from(accounts)
      .where(whereClause)
      .orderBy(
        sql`CASE WHEN ${accounts.archivedAt} IS NULL THEN 0 ELSE 1 END`,
        sql`LOWER(${accounts.institution})`,
        sql`LOWER(${accounts.name})`,
        asc(accounts.id),
      );

    return rows.map(mapRowToAccount);
  }

  async findById(userId: string, id: string): Promise<Account | null> {
    const rows = await this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.id, id)))
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToAccount(row) : null;
  }

  async save(userId: string, account: Account): Promise<void> {
    await this.db.insert(accounts).values(mapAccountToRow(userId, account));
  }

  async update(userId: string, account: Account): Promise<void> {
    await this.db
      .update(accounts)
      .set({
        name: account.name,
        institution: account.institution,
        type: account.type,
        initialBalanceCents: account.initialBalanceCents,
        startMonth: account.startMonth,
        bucketKey: account.bucketKey,
        kidRiskLevel: account.kidRiskLevel,
        archivedAt: account.archivedAt,
        updatedAt: account.updatedAt,
      })
      .where(and(eq(accounts.userId, userId), eq(accounts.id, account.id)));
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.id, id)));
  }

  async hasHistory(userId: string, id: string): Promise<boolean> {
    const flowRows = await this.db
      .select({ id: monthlyFlows.id })
      .from(monthlyFlows)
      .where(
        and(eq(monthlyFlows.userId, userId), eq(monthlyFlows.accountId, id)),
      )
      .limit(1);

    if (flowRows.length > 0) {
      return true;
    }

    const txRows = await this.db
      .select({ id: capitalTransactions.id })
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          or(
            eq(capitalTransactions.sourceAccountId, id),
            eq(capitalTransactions.targetAccountId, id),
          ),
        ),
      )
      .limit(1);

    return txRows.length > 0;
  }

  async getHistoryAccountIds(userId: string): Promise<Set<string>> {
    const [flowRows, txRows] = await Promise.all([
      this.db
        .selectDistinct({ accountId: monthlyFlows.accountId })
        .from(monthlyFlows)
        .where(eq(monthlyFlows.userId, userId)),
      this.db
        .select({
          sourceAccountId: capitalTransactions.sourceAccountId,
          targetAccountId: capitalTransactions.targetAccountId,
        })
        .from(capitalTransactions)
        .where(eq(capitalTransactions.userId, userId)),
    ]);

    const result = new Set<string>();
    for (const row of flowRows) {
      result.add(row.accountId);
    }
    for (const row of txRows) {
      if (row.sourceAccountId !== null) {
        result.add(row.sourceAccountId);
      }
      if (row.targetAccountId !== null) {
        result.add(row.targetAccountId);
      }
    }

    return result;
  }

  async getCurrentBalanceCents(userId: string, id: string): Promise<number> {
    const accountRows = await this.db
      .select({
        initialBalanceCents: accounts.initialBalanceCents,
        startMonth: accounts.startMonth,
      })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.id, id)))
      .limit(1);

    const accountRow = accountRows[0];
    if (accountRow === undefined) {
      throw new NotFoundError("Cuenta no encontrada.", { accountId: id });
    }

    const [flowSumRows, inflowSumRows, outflowSumRows] = await Promise.all([
      this.db
        .select({
          total: sql<number>`COALESCE(SUM(${monthlyFlows.incomeCents} - ${monthlyFlows.expenseCents} + ${monthlyFlows.adjustmentCents}), 0)`,
        })
        .from(monthlyFlows)
        .where(
          and(
            eq(monthlyFlows.userId, userId),
            eq(monthlyFlows.accountId, id),
            gte(monthlyFlows.yearMonth, accountRow.startMonth),
          ),
        ),
      this.db
        .select({
          total: sql<number>`COALESCE(SUM(${capitalTransactions.amountCents}), 0)`,
        })
        .from(capitalTransactions)
        .where(
          and(
            eq(capitalTransactions.userId, userId),
            eq(capitalTransactions.targetAccountId, id),
            gte(capitalTransactions.yearMonth, accountRow.startMonth),
          ),
        ),
      this.db
        .select({
          total: sql<number>`COALESCE(SUM(${capitalTransactions.amountCents}), 0)`,
        })
        .from(capitalTransactions)
        .where(
          and(
            eq(capitalTransactions.userId, userId),
            eq(capitalTransactions.sourceAccountId, id),
            gte(capitalTransactions.yearMonth, accountRow.startMonth),
          ),
        ),
    ]);

    const initial = Money.fromCents(accountRow.initialBalanceCents);
    const flowsNet = Money.fromCents(Number(flowSumRows[0]?.total ?? 0));
    const inflows = Money.fromCents(Number(inflowSumRows[0]?.total ?? 0));
    const outflows = Money.fromCents(Number(outflowSumRows[0]?.total ?? 0));

    return initial.add(flowsNet).add(inflows).subtract(outflows).cents;
  }

  async getCurrentBalancesByAccount(
    userId: string,
  ): Promise<Map<string, number>> {
    const [accountRows, flowRows, inflowRows, outflowRows] = await Promise.all([
      this.db
        .select({
          id: accounts.id,
          initialBalanceCents: accounts.initialBalanceCents,
        })
        .from(accounts)
        .where(eq(accounts.userId, userId)),
      this.db
        .select({
          accountId: monthlyFlows.accountId,
          total: sql<number>`COALESCE(SUM(${monthlyFlows.incomeCents} - ${monthlyFlows.expenseCents} + ${monthlyFlows.adjustmentCents}), 0)`,
        })
        .from(monthlyFlows)
        .innerJoin(
          accounts,
          and(
            eq(accounts.id, monthlyFlows.accountId),
            eq(accounts.userId, userId),
          ),
        )
        .where(
          and(
            eq(monthlyFlows.userId, userId),
            gte(monthlyFlows.yearMonth, accounts.startMonth),
          ),
        )
        .groupBy(monthlyFlows.accountId),
      this.db
        .select({
          accountId: capitalTransactions.targetAccountId,
          total: sql<number>`COALESCE(SUM(${capitalTransactions.amountCents}), 0)`,
        })
        .from(capitalTransactions)
        .innerJoin(
          accounts,
          and(
            eq(accounts.id, capitalTransactions.targetAccountId),
            eq(accounts.userId, userId),
          ),
        )
        .where(
          and(
            eq(capitalTransactions.userId, userId),
            isNotNull(capitalTransactions.targetAccountId),
            gte(capitalTransactions.yearMonth, accounts.startMonth),
          ),
        )
        .groupBy(capitalTransactions.targetAccountId),
      this.db
        .select({
          accountId: capitalTransactions.sourceAccountId,
          total: sql<number>`COALESCE(SUM(${capitalTransactions.amountCents}), 0)`,
        })
        .from(capitalTransactions)
        .innerJoin(
          accounts,
          and(
            eq(accounts.id, capitalTransactions.sourceAccountId),
            eq(accounts.userId, userId),
          ),
        )
        .where(
          and(
            eq(capitalTransactions.userId, userId),
            isNotNull(capitalTransactions.sourceAccountId),
            gte(capitalTransactions.yearMonth, accounts.startMonth),
          ),
        )
        .groupBy(capitalTransactions.sourceAccountId),
    ]);

    const flowsByAccount = new Map<string, number>();
    for (const row of flowRows) {
      flowsByAccount.set(row.accountId, Number(row.total));
    }

    const inflowsByAccount = new Map<string, number>();
    for (const row of inflowRows) {
      if (row.accountId !== null) {
        inflowsByAccount.set(row.accountId, Number(row.total));
      }
    }

    const outflowsByAccount = new Map<string, number>();
    for (const row of outflowRows) {
      if (row.accountId !== null) {
        outflowsByAccount.set(row.accountId, Number(row.total));
      }
    }

    const balances = new Map<string, number>();
    for (const acc of accountRows) {
      const initial = Money.fromCents(acc.initialBalanceCents);
      const flowsNet = Money.fromCents(flowsByAccount.get(acc.id) ?? 0);
      const inflows = Money.fromCents(inflowsByAccount.get(acc.id) ?? 0);
      const outflows = Money.fromCents(outflowsByAccount.get(acc.id) ?? 0);
      balances.set(
        acc.id,
        initial.add(flowsNet).add(inflows).subtract(outflows).cents,
      );
    }

    return balances;
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db.delete(accounts).where(eq(accounts.userId, userId));
  }

  async insertMany(userId: string, items: readonly Account[]): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((account) => mapAccountToRow(userId, account));
    for (const batch of chunkArray(rows)) {
      await this.db.insert(accounts).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(accounts)
      .where(eq(accounts.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
