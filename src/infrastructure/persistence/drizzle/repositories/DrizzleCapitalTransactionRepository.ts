import { and, eq } from "drizzle-orm";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { CapitalTransactionRepository } from "@/domain/ports/repositories";
import type { DbExecutor } from "@/infrastructure/persistence/drizzle/client";
import {
  mapCapitalTransactionToRow,
  mapRowToCapitalTransaction,
} from "@/infrastructure/persistence/drizzle/mappers/transaction.mapper";
import { capitalTransactions } from "@/infrastructure/persistence/drizzle/schema";

export class DrizzleCapitalTransactionRepository
  implements Pick<CapitalTransactionRepository, "save" | "findById">
{
  private readonly db: DbExecutor;

  constructor(db: DbExecutor) {
    this.db = db;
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
}
