import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";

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

export interface CreateMonthlyFlowParams {
  readonly id: string;
  readonly userId: string;
  readonly accountId: string;
  readonly yearMonth: string;
  readonly incomeCents: number;
  readonly expenseCents: number;
  readonly adjustmentCents: number;
  readonly isClosed?: boolean | undefined;
  readonly nowIso: string;
}

export function createMonthlyFlow(
  params: CreateMonthlyFlowParams,
): MonthlyFlow {
  const yearMonth = YearMonth.parse(params.yearMonth).toString();
  const income = Money.fromCents(params.incomeCents);
  if (income.isNegative()) {
    throw new ValidationError("Los ingresos no pueden ser negativos.", {
      field: "incomeCents",
      cents: params.incomeCents,
    });
  }

  const expense = Money.fromCents(params.expenseCents);
  if (expense.isNegative()) {
    throw new ValidationError("Los gastos no pueden ser negativos.", {
      field: "expenseCents",
      cents: params.expenseCents,
    });
  }

  const adjustment = Money.fromCents(params.adjustmentCents);

  return {
    id: params.id,
    userId: params.userId,
    accountId: params.accountId,
    yearMonth,
    incomeCents: income.cents,
    expenseCents: expense.cents,
    adjustmentCents: adjustment.cents,
    isClosed: params.isClosed ?? false,
    updatedAt: params.nowIso,
  };
}
