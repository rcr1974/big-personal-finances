import type { AccountType } from "@/shared/contracts/enums.contract";
import type { MonthlyFlowRowDto } from "@/shared/contracts/monthly-flows.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";

export interface EditableFlowDraft {
  incomeCents: number;
  expenseCents: number;
  adjustmentCents: number;
}

export interface ComputedDraftFlowRow {
  row: MonthlyFlowRowDto;
  incomeCents: number;
  expenseCents: number;
  adjustmentCents: number;
  baseBalanceCents: number;
  closingBalanceCents: number;
}

export type WizardStep = 1 | 2 | 3 | 4;

export interface WizardStepMeta {
  step: WizardStep;
  title: string;
  subtitle: string;
  nextLabel?: string;
}

export const WIZARD_STEPS: readonly WizardStepMeta[] = [
  {
    step: 1,
    title: "Movimientos de capital",
    subtitle:
      "Revisa o registra transferencias, compras, ventas y traspasos del mes.",
    nextLabel: "Siguiente: Cuentas bancarias",
  },
  {
    step: 2,
    title: "Cuentas bancarias",
    subtitle:
      "Introduce los ingresos y gastos del mes o cuadra el saldo directamente con tu banco.",
    nextLabel: "Siguiente: Valorar cartera",
  },
  {
    step: 3,
    title: "Valoración de cartera",
    subtitle:
      "Actualiza el valor de cierre de tus vehículos de inversión para este mes.",
    nextLabel: "Siguiente: Revisar y cerrar",
  },
  {
    step: 4,
    title: "Revisión y cierre",
    subtitle:
      "Comprueba la comparativa Antes vs. Después, revisa las alertas y confirma el cierre definitivo.",
  },
];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Corriente",
  savings: "Remunerada",
  cash: "Efectivo",
  broker_cash: "Efectivo Bróker",
};

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function formatIsoDateToEs(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (
    match === null ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getDefaultDateForYearMonth(yearMonth: string): string {
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (currentYm === yearMonth) {
    return `${yearMonth}-${String(now.getDate()).padStart(2, "0")}`;
  }
  return `${yearMonth}-01`;
}

export function formatTimeHHmm(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function getTransactionSourceName(tx: TransactionDto): string {
  return tx.sourceAccountName ?? tx.sourceVehicleName ?? "—";
}

export function getTransactionTargetName(tx: TransactionDto): string {
  return tx.targetAccountName ?? tx.targetVehicleName ?? "—";
}

export function computeDraftFlowRowPreview(
  row: MonthlyFlowRowDto,
  draft: EditableFlowDraft | undefined,
): ComputedDraftFlowRow {
  const incomeCents = draft?.incomeCents ?? row.incomeCents;
  const expenseCents = draft?.expenseCents ?? row.expenseCents;
  const adjustmentCents = draft?.adjustmentCents ?? row.adjustmentCents;
  const baseBalanceCents =
    row.openingBalanceCents +
    incomeCents -
    expenseCents +
    row.netCapitalMovementsCents;
  const closingBalanceCents = baseBalanceCents + adjustmentCents;

  return {
    row,
    incomeCents,
    expenseCents,
    adjustmentCents,
    baseBalanceCents,
    closingBalanceCents,
  };
}

export function sumDraftCents(values: readonly number[]): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}
