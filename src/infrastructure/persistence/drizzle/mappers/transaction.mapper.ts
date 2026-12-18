import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { capitalTransactions } from "@/infrastructure/persistence/drizzle/schema";

export type CapitalTransactionRow = typeof capitalTransactions.$inferSelect;
export type NewCapitalTransactionRow = typeof capitalTransactions.$inferInsert;

export function mapRowToCapitalTransaction(
  row: CapitalTransactionRow,
): CapitalTransaction {
  return {
    id: row.id,
    userId: row.userId,
    date: row.date,
    yearMonth: row.yearMonth,
    type: row.type,
    sourceAccountId: row.sourceAccountId,
    targetAccountId: row.targetAccountId,
    sourceVehicleId: row.sourceVehicleId,
    targetVehicleId: row.targetVehicleId,
    amountCents: row.amountCents,
    isFullLiquidation: row.isFullLiquidation,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

export function mapCapitalTransactionToRow(
  userId: string,
  transaction: CapitalTransaction,
): NewCapitalTransactionRow {
  return {
    id: transaction.id,
    userId,
    date: transaction.date,
    yearMonth: transaction.yearMonth,
    type: transaction.type,
    sourceAccountId: transaction.sourceAccountId,
    targetAccountId: transaction.targetAccountId,
    sourceVehicleId: transaction.sourceVehicleId,
    targetVehicleId: transaction.targetVehicleId,
    amountCents: transaction.amountCents,
    isFullLiquidation: transaction.isFullLiquidation,
    notes: transaction.notes,
    createdAt: transaction.createdAt,
  };
}
