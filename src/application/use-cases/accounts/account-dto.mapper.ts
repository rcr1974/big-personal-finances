import type { Account } from "@/domain/entities/Account";
import type { AccountDto } from "@/shared/contracts/accounts.contract";

export function toAccountDto(
  account: Account,
  currentBalanceCents: number,
  hasHistory: boolean,
): AccountDto {
  return {
    id: account.id,
    name: account.name,
    institution: account.institution,
    type: account.type,
    initialBalanceCents: account.initialBalanceCents,
    currentBalanceCents,
    startMonth: account.startMonth,
    bucketKey: account.bucketKey,
    kidRiskLevel: account.kidRiskLevel,
    hasHistory,
    archivedAt: account.archivedAt,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}
