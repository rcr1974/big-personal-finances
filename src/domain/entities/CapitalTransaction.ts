import { ValidationError } from "@/domain/errors/DomainError";
import { Money } from "@/domain/value-objects/Money";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import {
  TransactionTypeSchema,
  type TransactionType,
} from "@/shared/contracts/enums.contract";

const MAX_NOTES_LENGTH = 500;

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

export interface TransactionParticipants {
  readonly type: TransactionType;
  readonly sourceAccountId: string | null;
  readonly targetAccountId: string | null;
  readonly sourceVehicleId: string | null;
  readonly targetVehicleId: string | null;
  readonly isFullLiquidation: boolean;
}

export interface CreateCapitalTransactionParams {
  readonly id: string;
  readonly userId: string;
  readonly date: string;
  readonly type: TransactionType;
  readonly sourceAccountId?: string | null | undefined;
  readonly targetAccountId?: string | null | undefined;
  readonly sourceVehicleId?: string | null | undefined;
  readonly targetVehicleId?: string | null | undefined;
  readonly amountCents: number;
  readonly isFullLiquidation?: boolean | undefined;
  readonly notes?: string | null | undefined;
  readonly nowIso: string;
}

export interface UpdateCapitalTransactionChanges {
  readonly date?: string | undefined;
  readonly type?: TransactionType | undefined;
  readonly sourceAccountId?: string | null | undefined;
  readonly targetAccountId?: string | null | undefined;
  readonly sourceVehicleId?: string | null | undefined;
  readonly targetVehicleId?: string | null | undefined;
  readonly amountCents?: number | undefined;
  readonly notes?: string | null | undefined;
}

function normalizeNotes(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > MAX_NOTES_LENGTH) {
    throw new ValidationError(`Máximo ${MAX_NOTES_LENGTH} caracteres.`, {
      field: "notes",
      maxLength: MAX_NOTES_LENGTH,
    });
  }
  return trimmed;
}

function validateTransferParticipants(
  participants: TransactionParticipants,
): void {
  const { sourceAccountId, targetAccountId, sourceVehicleId, targetVehicleId } =
    participants;
  if (sourceAccountId === null || targetAccountId === null) {
    throw new ValidationError(
      "Una transferencia requiere cuenta origen y cuenta destino.",
    );
  }
  if (sourceAccountId === targetAccountId) {
    throw new ValidationError(
      "La cuenta destino debe ser distinta de la origen.",
      { field: "targetAccountId" },
    );
  }
  if (sourceVehicleId !== null || targetVehicleId !== null) {
    throw new ValidationError("Una transferencia no puede incluir vehículos.");
  }
}

function validateBuyParticipants(participants: TransactionParticipants): void {
  const { sourceAccountId, targetAccountId, sourceVehicleId, targetVehicleId } =
    participants;
  if (sourceAccountId === null || targetVehicleId === null) {
    throw new ValidationError(
      "Una compra requiere cuenta origen y vehículo destino.",
    );
  }
  if (targetAccountId !== null || sourceVehicleId !== null) {
    throw new ValidationError(
      "Una compra solo admite cuenta origen y vehículo destino.",
    );
  }
}

function validateSellParticipants(participants: TransactionParticipants): void {
  const { sourceAccountId, targetAccountId, sourceVehicleId, targetVehicleId } =
    participants;
  if (sourceVehicleId === null || targetAccountId === null) {
    throw new ValidationError(
      "Una venta requiere vehículo origen y cuenta destino.",
    );
  }
  if (sourceAccountId !== null || targetVehicleId !== null) {
    throw new ValidationError(
      "Una venta solo admite vehículo origen y cuenta destino.",
    );
  }
}

function validateSwitchParticipants(
  participants: TransactionParticipants,
): void {
  const { sourceAccountId, targetAccountId, sourceVehicleId, targetVehicleId } =
    participants;
  if (sourceVehicleId === null || targetVehicleId === null) {
    throw new ValidationError(
      "Un traspaso requiere vehículo origen y vehículo destino.",
    );
  }
  if (sourceVehicleId === targetVehicleId) {
    throw new ValidationError(
      "El vehículo destino debe ser distinto del origen.",
      { field: "targetVehicleId" },
    );
  }
  if (sourceAccountId !== null || targetAccountId !== null) {
    throw new ValidationError(
      "Un traspaso no puede incluir cuentas bancarias.",
    );
  }
}

export function validateTransactionParticipants(
  participants: TransactionParticipants,
): void {
  const parsedType = TransactionTypeSchema.safeParse(participants.type);
  if (!parsedType.success) {
    throw new ValidationError("Tipo de movimiento no válido.", {
      field: "type",
      value: participants.type,
    });
  }

  if (participants.isFullLiquidation && participants.type !== "sell") {
    throw new ValidationError(
      "La liquidación total solo aplica a ventas/reembolsos.",
      { field: "isFullLiquidation" },
    );
  }

  switch (participants.type) {
    case "transfer":
      validateTransferParticipants(participants);
      return;
    case "buy":
      validateBuyParticipants(participants);
      return;
    case "sell":
      validateSellParticipants(participants);
      return;
    case "switch":
      validateSwitchParticipants(participants);
      return;
  }
}

function parsePositiveAmountCents(cents: number): number {
  const amount = Money.fromCents(cents);
  if (!amount.isPositive()) {
    throw new ValidationError("El importe debe ser mayor que 0,00 €.", {
      field: "amountCents",
      cents,
    });
  }
  return amount.cents;
}

export function createCapitalTransaction(
  params: CreateCapitalTransactionParams,
): CapitalTransaction {
  const yearMonth = YearMonth.fromIsoDate(params.date).toString();
  const amountCents = parsePositiveAmountCents(params.amountCents);

  const sourceAccountId = params.sourceAccountId ?? null;
  const targetAccountId = params.targetAccountId ?? null;
  const sourceVehicleId = params.sourceVehicleId ?? null;
  const targetVehicleId = params.targetVehicleId ?? null;
  const isFullLiquidation = params.isFullLiquidation ?? false;
  const notes = normalizeNotes(params.notes);

  validateTransactionParticipants({
    type: params.type,
    sourceAccountId,
    targetAccountId,
    sourceVehicleId,
    targetVehicleId,
    isFullLiquidation,
  });

  return {
    id: params.id,
    userId: params.userId,
    date: params.date,
    yearMonth,
    type: params.type,
    sourceAccountId,
    targetAccountId,
    sourceVehicleId,
    targetVehicleId,
    amountCents,
    isFullLiquidation,
    notes,
    createdAt: params.nowIso,
  };
}

export function updateCapitalTransaction(
  existing: CapitalTransaction,
  changes: UpdateCapitalTransactionChanges,
): CapitalTransaction {
  const hasAnyChange =
    changes.date !== undefined ||
    changes.type !== undefined ||
    changes.sourceAccountId !== undefined ||
    changes.targetAccountId !== undefined ||
    changes.sourceVehicleId !== undefined ||
    changes.targetVehicleId !== undefined ||
    changes.amountCents !== undefined ||
    changes.notes !== undefined;

  if (!hasAnyChange) {
    throw new ValidationError(
      "Debe proporcionar al menos un campo para actualizar.",
    );
  }

  const date = changes.date !== undefined ? changes.date : existing.date;
  const yearMonth =
    changes.date !== undefined
      ? YearMonth.fromIsoDate(changes.date).toString()
      : existing.yearMonth;

  const amountCents =
    changes.amountCents !== undefined
      ? parsePositiveAmountCents(changes.amountCents)
      : existing.amountCents;

  const type = changes.type !== undefined ? changes.type : existing.type;
  const sourceAccountId =
    changes.sourceAccountId !== undefined
      ? changes.sourceAccountId
      : existing.sourceAccountId;
  const targetAccountId =
    changes.targetAccountId !== undefined
      ? changes.targetAccountId
      : existing.targetAccountId;
  const sourceVehicleId =
    changes.sourceVehicleId !== undefined
      ? changes.sourceVehicleId
      : existing.sourceVehicleId;
  const targetVehicleId =
    changes.targetVehicleId !== undefined
      ? changes.targetVehicleId
      : existing.targetVehicleId;
  const notes =
    changes.notes !== undefined ? normalizeNotes(changes.notes) : existing.notes;

  validateTransactionParticipants({
    type,
    sourceAccountId,
    targetAccountId,
    sourceVehicleId,
    targetVehicleId,
    isFullLiquidation: existing.isFullLiquidation,
  });

  return {
    ...existing,
    date,
    yearMonth,
    type,
    sourceAccountId,
    targetAccountId,
    sourceVehicleId,
    targetVehicleId,
    amountCents,
    notes,
  };
}
