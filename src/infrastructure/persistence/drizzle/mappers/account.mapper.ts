import type { Account } from "@/domain/entities/Account";
import type { accounts } from "@/infrastructure/persistence/drizzle/schema";

export type AccountRow = typeof accounts.$inferSelect;
export type NewAccountRow = typeof accounts.$inferInsert;

export function mapRowToAccount(row: AccountRow): Account {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    institution: row.institution,
    type: row.type,
    initialBalanceCents: row.initialBalanceCents,
    startMonth: row.startMonth,
    bucketKey: row.bucketKey,
    kidRiskLevel: row.kidRiskLevel,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapAccountToRow(
  userId: string,
  account: Account,
): NewAccountRow {
  return {
    id: account.id,
    userId,
    name: account.name,
    institution: account.institution,
    type: account.type,
    initialBalanceCents: account.initialBalanceCents,
    startMonth: account.startMonth,
    bucketKey: account.bucketKey,
    kidRiskLevel: account.kidRiskLevel,
    archivedAt: account.archivedAt,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}
