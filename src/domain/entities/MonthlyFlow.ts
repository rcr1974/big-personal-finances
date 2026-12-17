export interface MonthlyFlow {
  readonly id: string;
  readonly userId: string;
  readonly accountId: string;
  readonly yearMonth: string;
  readonly incomeCents: number;
  readonly expenseCents: number;
  readonly adjustmentCents: number;
  readonly isClosed: boolean;
  readonly updatedAt: string;
}
