import {
  type GetMonthlyCloseDraftResponseDto,
  MonthlyCloseFlowInputSchema,
  type MonthlyClosePayloadInput,
  MonthlyCloseValuationInputSchema,
} from "@/shared/contracts/monthly-close.contract";
import type { MonthlyFlowRowDto } from "@/shared/contracts/monthly-flows.contract";
import type { TransactionDto } from "@/shared/contracts/transactions.contract";
import { ACCOUNT_TYPE_LABELS, MONTHS_SHORT } from "@/shared/formatters";
import type { EditableValuationDraft } from "@/ui/features/monthly-close/Step3Valuations";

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

export { ACCOUNT_TYPE_LABELS };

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

export function formatIsoDateShortEs(isoDate: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/.exec(isoDate);
  if (
    match === null ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return isoDate;
  }
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  const monthLabel = MONTHS_SHORT[monthIdx]?.toLowerCase();
  if (monthLabel === undefined) {
    return isoDate;
  }
  const day = Number.parseInt(match[3], 10);
  return `${day} ${monthLabel} ${match[1]}`;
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

export function buildMonthlyClosePayload(
  draft: GetMonthlyCloseDraftResponseDto | undefined,
  flowOverrides: Readonly<Record<string, EditableFlowDraft>>,
  valuationOverrides: Readonly<Record<string, EditableValuationDraft>>,
): MonthlyClosePayloadInput | null {
  if (draft === undefined) {
    return null;
  }

  return {
    yearMonth: draft.yearMonth,
    flows: draft.accountFlows.map((row) => {
      const override = flowOverrides[row.accountId];
      return {
        accountId: row.accountId,
        incomeCents: override?.incomeCents ?? row.incomeCents,
        expenseCents: override?.expenseCents ?? row.expenseCents,
        adjustmentCents: override?.adjustmentCents ?? row.adjustmentCents,
      };
    }),
    valuations: draft.vehicleValuations
      .filter((row) => !row.isArchived)
      .map((row) => {
        const override = valuationOverrides[row.vehicleId];
        return {
          vehicleId: row.vehicleId,
          totalValueCents: override?.totalValueCents ?? row.totalValueCents,
          infoUnits: override?.infoUnits ?? row.infoUnits,
          infoUnitPriceCents:
            override?.infoUnitPriceCents ?? row.infoUnitPriceCents,
        };
      }),
  };
}

function validateFlowStep(
  draft: GetMonthlyCloseDraftResponseDto,
  flowOverrides: Readonly<Record<string, EditableFlowDraft>>,
): string | null {
  for (const row of draft.accountFlows) {
    const override = flowOverrides[row.accountId];
    const parsed = MonthlyCloseFlowInputSchema.safeParse({
      accountId: row.accountId,
      incomeCents: override?.incomeCents ?? row.incomeCents,
      expenseCents: override?.expenseCents ?? row.expenseCents,
      adjustmentCents: override?.adjustmentCents ?? row.adjustmentCents,
    });
    if (!parsed.success) {
      return `Revisa los importes de «${row.accountName}»: los ingresos y gastos deben ser mayores o iguales a 0,00 €.`;
    }
  }
  return null;
}

function validateValuationStep(
  draft: GetMonthlyCloseDraftResponseDto,
  valuationOverrides: Readonly<Record<string, EditableValuationDraft>>,
): string | null {
  for (const row of draft.vehicleValuations) {
    if (row.isArchived) {
      continue;
    }
    const override = valuationOverrides[row.vehicleId];
    const parsed = MonthlyCloseValuationInputSchema.safeParse({
      vehicleId: row.vehicleId,
      totalValueCents: override?.totalValueCents ?? row.totalValueCents,
      infoUnits: override?.infoUnits ?? row.infoUnits,
      infoUnitPriceCents:
        override?.infoUnitPriceCents ?? row.infoUnitPriceCents,
    });
    if (!parsed.success) {
      return `Revisa la valoración de «${row.vehicleName}»: debe ser un importe válido mayor o igual a 0,00 €.`;
    }
  }
  return null;
}

export function validateMonthlyCloseStep(params: {
  step: WizardStep;
  draft: GetMonthlyCloseDraftResponseDto | undefined;
  flowOverrides: Readonly<Record<string, EditableFlowDraft>>;
  valuationOverrides: Readonly<Record<string, EditableValuationDraft>>;
}): string | null {
  if (params.draft === undefined) {
    return "El borrador del mes todavía no está disponible.";
  }
  if (params.step === 2) {
    return validateFlowStep(params.draft, params.flowOverrides);
  }
  if (params.step === 3) {
    return validateValuationStep(params.draft, params.valuationOverrides);
  }
  return null;
}
