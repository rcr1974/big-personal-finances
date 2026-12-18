import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";

export interface TransactionParticipantNames {
  readonly sourceAccountName: string | null;
  readonly targetAccountName: string | null;
  readonly sourceVehicleName: string | null;
  readonly targetVehicleName: string | null;
}

export function toTransactionDto(
  transaction: CapitalTransaction,
  names: TransactionParticipantNames,
): TransactionDto {
  return {
    id: transaction.id,
    date: transaction.date,
    yearMonth: transaction.yearMonth,
    type: transaction.type,
    sourceAccountId: transaction.sourceAccountId,
    sourceAccountName: names.sourceAccountName,
    targetAccountId: transaction.targetAccountId,
    targetAccountName: names.targetAccountName,
    sourceVehicleId: transaction.sourceVehicleId,
    sourceVehicleName: names.sourceVehicleName,
    targetVehicleId: transaction.targetVehicleId,
    targetVehicleName: names.targetVehicleName,
    amountCents: transaction.amountCents,
    isFullLiquidation: transaction.isFullLiquidation,
    notes: transaction.notes,
    createdAt: transaction.createdAt,
  };
}
