import type { TransactionType } from "@/shared/contracts/enums.contract";

export interface CapitalTransaction {
  readonly id: string;
  readonly userId: string;
  readonly date: string;
  readonly yearMonth: string;
  readonly type: TransactionType;
  readonly sourceAccountId: string | null;
  readonly targetAccountId: string | null;
  readonly sourceVehicleId: string | null;
  readonly targetVehicleId: string | null;
  readonly amountCents: number;
  readonly isFullLiquidation: boolean;
  readonly notes: string | null;
  readonly createdAt: string;
}
