import { z } from "zod";
import type { AccountDto } from "@/shared/contracts/accounts.contract";
import { IsoDateSchema } from "@/shared/contracts/common.contract";
import {
  type TransactionType,
  TransactionTypeSchema,
} from "@/shared/contracts/enums.contract";
import {
  PositiveCentsSchema,
  type RecordTransactionInput,
  RecordTransactionInputSchema,
  type TransactionDto,
  type UpdateTransactionInput,
  UpdateTransactionInputSchema,
} from "@/shared/contracts/transactions.contract";
import type { VehicleDto } from "@/shared/contracts/vehicles.contract";

export const TRANSACTION_TYPE_OPTIONS: ReadonlyArray<{
  value: TransactionType;
  label: string;
}> = [
  { value: "transfer", label: "Transferencia" },
  { value: "buy", label: "Compra" },
  { value: "sell", label: "Venta" },
  { value: "switch", label: "Traspaso" },
];

export interface SelectOption {
  id: string;
  label: string;
}

export interface ParticipantVisibility {
  showSourceAccount: boolean;
  showTargetAccount: boolean;
  showSourceVehicle: boolean;
  showTargetVehicle: boolean;
}

interface TransactionFormRaw {
  date: string;
  type: TransactionType;
  sourceAccountId: string;
  targetAccountId: string;
  sourceVehicleId: string;
  targetVehicleId: string;
  amountCents: number | null;
  isFullLiquidation: boolean;
  notes: string;
}

function addFieldIssue(
  ctx: z.RefinementCtx,
  field: keyof TransactionFormRaw,
  message: string,
) {
  ctx.addIssue({ code: "custom", path: [field], message });
}

function validateTransferParticipants(
  data: TransactionFormRaw,
  ctx: z.RefinementCtx,
) {
  if (data.sourceAccountId.length === 0) {
    addFieldIssue(ctx, "sourceAccountId", "Selecciona la cuenta origen");
  }
  if (data.targetAccountId.length === 0) {
    addFieldIssue(ctx, "targetAccountId", "Selecciona la cuenta destino");
  } else if (data.sourceAccountId === data.targetAccountId) {
    addFieldIssue(
      ctx,
      "targetAccountId",
      "La cuenta destino debe ser distinta de la origen",
    );
  }
}

function validateBuyParticipants(
  data: TransactionFormRaw,
  ctx: z.RefinementCtx,
) {
  if (data.sourceAccountId.length === 0) {
    addFieldIssue(ctx, "sourceAccountId", "Selecciona la cuenta origen");
  }
  if (data.targetVehicleId.length === 0) {
    addFieldIssue(ctx, "targetVehicleId", "Selecciona el vehículo destino");
  }
}

function validateSellParticipants(
  data: TransactionFormRaw,
  ctx: z.RefinementCtx,
) {
  if (data.sourceVehicleId.length === 0) {
    addFieldIssue(ctx, "sourceVehicleId", "Selecciona el vehículo origen");
  }
  if (data.targetAccountId.length === 0) {
    addFieldIssue(ctx, "targetAccountId", "Selecciona la cuenta destino");
  }
}

function validateSwitchParticipants(
  data: TransactionFormRaw,
  ctx: z.RefinementCtx,
) {
  if (data.sourceVehicleId.length === 0) {
    addFieldIssue(ctx, "sourceVehicleId", "Selecciona el vehículo origen");
  }
  if (data.targetVehicleId.length === 0) {
    addFieldIssue(ctx, "targetVehicleId", "Selecciona el vehículo destino");
  } else if (data.sourceVehicleId === data.targetVehicleId) {
    addFieldIssue(
      ctx,
      "targetVehicleId",
      "El vehículo destino debe ser distinto del origen",
    );
  }
}

const PARTICIPANT_VALIDATORS: Record<
  TransactionType,
  (data: TransactionFormRaw, ctx: z.RefinementCtx) => void
> = {
  transfer: validateTransferParticipants,
  buy: validateBuyParticipants,
  sell: validateSellParticipants,
  switch: validateSwitchParticipants,
};

export const TransactionFormSchema = z
  .object({
    date: IsoDateSchema,
    type: TransactionTypeSchema,
    sourceAccountId: z.string(),
    targetAccountId: z.string(),
    sourceVehicleId: z.string(),
    targetVehicleId: z.string(),
    amountCents: z.number().int().nullable(),
    isFullLiquidation: z.boolean(),
    notes: z.string().trim().max(500, "Máximo 500 caracteres"),
  })
  .superRefine((data, ctx) => {
    if (
      data.amountCents === null ||
      !PositiveCentsSchema.safeParse(data.amountCents).success
    ) {
      addFieldIssue(ctx, "amountCents", "El importe debe ser mayor que 0,00 €");
    }

    if (data.isFullLiquidation && data.type !== "sell") {
      addFieldIssue(
        ctx,
        "isFullLiquidation",
        "La liquidación total solo aplica a ventas/reembolsos",
      );
    }

    PARTICIPANT_VALIDATORS[data.type](data, ctx);
  });

export type TransactionFormValues = z.infer<typeof TransactionFormSchema>;

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTransactionDrawerErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}

export function getDefaultTransactionFormValues(
  transaction: TransactionDto | null | undefined,
  defaultDate?: string,
): TransactionFormValues {
  if (transaction !== null && transaction !== undefined) {
    return {
      date: transaction.date,
      type: transaction.type,
      sourceAccountId: transaction.sourceAccountId ?? "",
      targetAccountId: transaction.targetAccountId ?? "",
      sourceVehicleId: transaction.sourceVehicleId ?? "",
      targetVehicleId: transaction.targetVehicleId ?? "",
      amountCents: transaction.amountCents,
      isFullLiquidation: transaction.isFullLiquidation,
      notes: transaction.notes ?? "",
    };
  }

  return {
    date: defaultDate ?? getTodayIsoDate(),
    type: "transfer",
    sourceAccountId: "",
    targetAccountId: "",
    sourceVehicleId: "",
    targetVehicleId: "",
    amountCents: null,
    isFullLiquidation: false,
    notes: "",
  };
}

export function getParticipantVisibility(
  type: TransactionType,
): ParticipantVisibility {
  return {
    showSourceAccount: type === "transfer" || type === "buy",
    showTargetAccount: type === "transfer" || type === "sell",
    showSourceVehicle: type === "sell" || type === "switch",
    showTargetVehicle: type === "buy" || type === "switch",
  };
}

export function buildParticipantsPayload(values: TransactionFormValues) {
  const visibility = getParticipantVisibility(values.type);
  return {
    sourceAccountId: visibility.showSourceAccount
      ? values.sourceAccountId
      : null,
    targetAccountId: visibility.showTargetAccount
      ? values.targetAccountId
      : null,
    sourceVehicleId: visibility.showSourceVehicle
      ? values.sourceVehicleId
      : null,
    targetVehicleId: visibility.showTargetVehicle
      ? values.targetVehicleId
      : null,
  };
}

export function buildUpdateTransactionPayload(
  values: TransactionFormValues,
): UpdateTransactionInput {
  const participants = buildParticipantsPayload(values);
  return UpdateTransactionInputSchema.parse({
    date: values.date,
    type: values.type,
    ...participants,
    amountCents: values.amountCents ?? undefined,
    notes: values.notes.length > 0 ? values.notes : null,
  });
}

export function buildRecordTransactionPayload(
  values: TransactionFormValues,
): RecordTransactionInput {
  const participants = buildParticipantsPayload(values);
  return RecordTransactionInputSchema.parse({
    date: values.date,
    type: values.type,
    ...participants,
    amountCents: values.amountCents,
    isFullLiquidation:
      values.type === "sell" ? values.isFullLiquidation : false,
    notes: values.notes.length > 0 ? values.notes : null,
  });
}

function appendArchivedRefs(
  options: SelectOption[],
  refs: ReadonlyArray<{ id: string | null; name: string | null }>,
  fallbackLabel: string,
  archivedSuffix: string,
): SelectOption[] {
  for (const ref of refs) {
    if (ref.id !== null && !options.some((option) => option.id === ref.id)) {
      options.push({
        id: ref.id,
        label: `${ref.name ?? fallbackLabel} (${archivedSuffix})`,
      });
    }
  }
  return options;
}

export function buildAccountSelectOptions(
  activeAccounts: readonly AccountDto[] | undefined,
  transaction: TransactionDto | null,
): SelectOption[] {
  const options: SelectOption[] = (activeAccounts ?? []).map((acc) => ({
    id: acc.id,
    label: `${acc.name} — ${acc.institution}`,
  }));

  if (transaction === null) {
    return options;
  }

  return appendArchivedRefs(
    options,
    [
      { id: transaction.sourceAccountId, name: transaction.sourceAccountName },
      { id: transaction.targetAccountId, name: transaction.targetAccountName },
    ],
    "Cuenta",
    "archivada",
  );
}

export function buildVehicleSelectOptions(
  activeVehicles: readonly VehicleDto[] | undefined,
  transaction: TransactionDto | null,
): SelectOption[] {
  const options: SelectOption[] = (activeVehicles ?? []).map((veh) => ({
    id: veh.id,
    label: `${veh.name} — ${veh.institution}`,
  }));

  if (transaction === null) {
    return options;
  }

  return appendArchivedRefs(
    options,
    [
      { id: transaction.sourceVehicleId, name: transaction.sourceVehicleName },
      { id: transaction.targetVehicleId, name: transaction.targetVehicleName },
    ],
    "Vehículo",
    "archivado",
  );
}
