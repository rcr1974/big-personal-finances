import type { AccountType } from "@/shared/contracts/enums.contract";

export interface Account {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly institution: string;
  readonly type: AccountType;
  readonly initialBalanceCents: number;
  readonly startMonth: string;
  readonly archivedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}
