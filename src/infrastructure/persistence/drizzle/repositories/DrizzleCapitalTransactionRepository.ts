import { and, asc, desc, eq, gte, lte, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type {
  CapitalTransactionListFilters,
  CapitalTransactionRepository,
  CapitalTransactionWithNames,
} from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapCapitalTransactionToRow,
  mapRowToCapitalTransaction,
} from "@/infrastructure/persistence/drizzle/mappers/transaction.mapper";
import {
  accounts,
  capitalTransactions,
  vehicles,
} from "@/infrastructure/persistence/drizzle/schema";
import { chunkArray } from "@/infrastructure/persistence/drizzle/repositories/batch";

export class DrizzleCapitalTransactionRepository
  implements CapitalTransactionRepository
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
  }

  async findAll(userId: string): Promise<CapitalTransaction[]> {
    const rows = await this.db
      .select()
      .from(capitalTransactions)
      .where(eq(capitalTransactions.userId, userId))
      .orderBy(
        asc(capitalTransactions.date),
        asc(capitalTransactions.createdAt),
        asc(capitalTransactions.id),
      );

    return rows.map(mapRowToCapitalTransaction);
  }

  async findByAccount(
    userId: string,
    accountId: string,
  ): Promise<CapitalTransaction[]> {
    const rows = await this.db
      .select()
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          or(
            eq(capitalTransactions.sourceAccountId, accountId),
            eq(capitalTransactions.targetAccountId, accountId),
          ),
        ),
      )
      .orderBy(
        asc(capitalTransactions.yearMonth),
        asc(capitalTransactions.date),
        asc(capitalTransactions.id),
      );

    return rows.map(mapRowToCapitalTransaction);
  }

  async findByVehicle(
    userId: string,
    vehicleId: string,
  ): Promise<CapitalTransaction[]> {
    const rows = await this.db
      .select()
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          or(
            eq(capitalTransactions.sourceVehicleId, vehicleId),
            eq(capitalTransactions.targetVehicleId, vehicleId),
          ),
        ),
      )
      .orderBy(
        asc(capitalTransactions.yearMonth),
        asc(capitalTransactions.date),
        asc(capitalTransactions.id),
      );

    return rows.map(mapRowToCapitalTransaction);
  }

  async save(userId: string, transaction: CapitalTransaction): Promise<void> {
    await this.db
      .insert(capitalTransactions)
      .values(mapCapitalTransactionToRow(userId, transaction));
  }

  async findById(
    userId: string,
    id: string,
  ): Promise<CapitalTransaction | null> {
    const rows = await this.db
      .select()
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          eq(capitalTransactions.id, id),
        ),
      )
      .limit(1);

    const row = rows[0];
    return row !== undefined ? mapRowToCapitalTransaction(row) : null;
  }

  async findAllWithNames(
    userId: string,
    filters: CapitalTransactionListFilters = {},
  ): Promise<CapitalTransactionWithNames[]> {
    const sourceAccount = alias(accounts, "source_account");
    const targetAccount = alias(accounts, "target_account");
    const sourceVehicle = alias(vehicles, "source_vehicle");
    const targetVehicle = alias(vehicles, "target_vehicle");

    const conditions: SQL[] = [eq(capitalTransactions.userId, userId)];

    if (filters.fromDate !== undefined) {
      conditions.push(gte(capitalTransactions.date, filters.fromDate));
    }
    if (filters.toDate !== undefined) {
      conditions.push(lte(capitalTransactions.date, filters.toDate));
    }
    if (filters.type !== undefined) {
      conditions.push(eq(capitalTransactions.type, filters.type));
    }
    if (filters.accountId !== undefined) {
      const accountMatch = or(
        eq(capitalTransactions.sourceAccountId, filters.accountId),
        eq(capitalTransactions.targetAccountId, filters.accountId),
      );
      if (accountMatch !== undefined) {
        conditions.push(accountMatch);
      }
    }
    if (filters.vehicleId !== undefined) {
      const vehicleMatch = or(
        eq(capitalTransactions.sourceVehicleId, filters.vehicleId),
        eq(capitalTransactions.targetVehicleId, filters.vehicleId),
      );
      if (vehicleMatch !== undefined) {
        conditions.push(vehicleMatch);
      }
    }

    const rows = await this.db
      .select({
        transaction: capitalTransactions,
        sourceAccountName: sourceAccount.name,
        targetAccountName: targetAccount.name,
        sourceVehicleName: sourceVehicle.name,
        targetVehicleName: targetVehicle.name,
      })
      .from(capitalTransactions)
      .leftJoin(
        sourceAccount,
        and(
          eq(capitalTransactions.sourceAccountId, sourceAccount.id),
          eq(sourceAccount.userId, userId),
        ),
      )
      .leftJoin(
        targetAccount,
        and(
          eq(capitalTransactions.targetAccountId, targetAccount.id),
          eq(targetAccount.userId, userId),
        ),
      )
      .leftJoin(
        sourceVehicle,
        and(
          eq(capitalTransactions.sourceVehicleId, sourceVehicle.id),
          eq(sourceVehicle.userId, userId),
        ),
      )
      .leftJoin(
        targetVehicle,
        and(
          eq(capitalTransactions.targetVehicleId, targetVehicle.id),
          eq(targetVehicle.userId, userId),
        ),
      )
      .where(and(...conditions))
      .orderBy(
        desc(capitalTransactions.date),
        desc(capitalTransactions.createdAt),
        desc(capitalTransactions.id),
      );

    return rows.map((row) => ({
      transaction: mapRowToCapitalTransaction(row.transaction),
      sourceAccountName: row.sourceAccountName ?? null,
      targetAccountName: row.targetAccountName ?? null,
      sourceVehicleName: row.sourceVehicleName ?? null,
      targetVehicleName: row.targetVehicleName ?? null,
    }));
  }

  async findUpToMonth(
    userId: string,
    yearMonth: string,
  ): Promise<CapitalTransaction[]> {
    const rows = await this.db
      .select()
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          lte(capitalTransactions.yearMonth, yearMonth),
        ),
      )
      .orderBy(
        asc(capitalTransactions.yearMonth),
        asc(capitalTransactions.date),
        asc(capitalTransactions.id),
      );

    return rows.map(mapRowToCapitalTransaction);
  }

  async findByAccountUpToMonth(
    userId: string,
    accountId: string,
    yearMonth: string,
  ): Promise<CapitalTransaction[]> {
    const rows = await this.db
      .select()
      .from(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          lte(capitalTransactions.yearMonth, yearMonth),
          or(
            eq(capitalTransactions.sourceAccountId, accountId),
            eq(capitalTransactions.targetAccountId, accountId),
          ),
        ),
      )
      .orderBy(
        asc(capitalTransactions.yearMonth),
        asc(capitalTransactions.date),
        asc(capitalTransactions.id),
      );

    return rows.map(mapRowToCapitalTransaction);
  }

  async update(userId: string, transaction: CapitalTransaction): Promise<void> {
    await this.db
      .update(capitalTransactions)
      .set({
        date: transaction.date,
        yearMonth: transaction.yearMonth,
        type: transaction.type,
        sourceAccountId: transaction.sourceAccountId,
        targetAccountId: transaction.targetAccountId,
        sourceVehicleId: transaction.sourceVehicleId,
        targetVehicleId: transaction.targetVehicleId,
        amountCents: transaction.amountCents,
        notes: transaction.notes,
      })
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          eq(capitalTransactions.id, transaction.id),
        ),
      );
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.db
      .delete(capitalTransactions)
      .where(
        and(
          eq(capitalTransactions.userId, userId),
          eq(capitalTransactions.id, id),
        ),
      );
  }

  async deleteAllByUser(userId: string): Promise<void> {
    await this.db
      .delete(capitalTransactions)
      .where(eq(capitalTransactions.userId, userId));
  }

  async insertMany(
    userId: string,
    items: readonly CapitalTransaction[],
  ): Promise<void> {
    if (items.length === 0) {
      return;
    }
    const rows = items.map((transaction) =>
      mapCapitalTransactionToRow(userId, transaction),
    );
    for (const batch of chunkArray(rows)) {
      await this.db.insert(capitalTransactions).values(batch);
    }
  }

  async countByUser(userId: string): Promise<number> {
    const rows = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(capitalTransactions)
      .where(eq(capitalTransactions.userId, userId));
    return Number(rows[0]?.count ?? 0);
  }
}
