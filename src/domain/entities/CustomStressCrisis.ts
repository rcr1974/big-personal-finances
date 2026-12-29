import { ValidationError } from "@/domain/errors/DomainError";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import { MIN_VALID_YEAR } from "@/shared/contracts/common.contract";
import {
  STRESS_CASH_DRAWDOWN_MAX_BPS,
  STRESS_CASH_DRAWDOWN_MIN_BPS,
  STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  STRESS_CRISIS_DRAWDOWN_MIN_BPS,
  STRESS_CRISIS_NAME_MAX_LENGTH,
  STRESS_CRISIS_NAME_MIN_LENGTH,
  STRESS_GOLD_DRAWDOWN_MAX_BPS,
  STRESS_MSCI_WORLD_DRAWDOWN_MAX_BPS,
  STRESS_NOTES_MAX_LENGTH,
  STRESS_RECOVERY_MONTHS_MAX,
  STRESS_RECOVERY_MONTHS_MIN,
} from "@/shared/contracts/stress-test.contract";

const MIN_CRISIS_YEAR_MONTH = YearMonth.of(MIN_VALID_YEAR, 1);

export interface CustomStressCrisis {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly peakMonth: string;
  readonly troughMonth: string;
  readonly recoveryMonths: number;
  readonly msciWorldDrawdownBps: number;
  readonly balanced6040DrawdownBps: number;
  readonly bondEurDrawdownBps: number;
  readonly cashEurDrawdownBps: number;
  readonly goldEurDrawdownBps: number;
  readonly alternativesDrawdownBps: number;
  readonly description: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateCustomStressCrisisParams {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly peakMonth: string;
  readonly troughMonth: string;
  readonly recoveryMonths: number;
  readonly msciWorldDrawdownBps: number;
  readonly balanced6040DrawdownBps: number;
  readonly bondEurDrawdownBps: number;
  readonly cashEurDrawdownBps: number;
  readonly goldEurDrawdownBps: number;
  readonly alternativesDrawdownBps: number;
  readonly description?: string | null | undefined;
  readonly createdAt?: string | undefined;
  readonly updatedAt?: string | undefined;
  readonly nowIso?: string | undefined;
  readonly maxYearMonth?: YearMonth | undefined;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function validateCrisisName(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length < STRESS_CRISIS_NAME_MIN_LENGTH ||
    trimmed.length > STRESS_CRISIS_NAME_MAX_LENGTH
  ) {
    throw new ValidationError(
      `El nombre del episodio debe tener entre ${STRESS_CRISIS_NAME_MIN_LENGTH} y ${STRESS_CRISIS_NAME_MAX_LENGTH} caracteres.`,
      {
        field: "name",
        minLength: STRESS_CRISIS_NAME_MIN_LENGTH,
        maxLength: STRESS_CRISIS_NAME_MAX_LENGTH,
      },
    );
  }
  return trimmed;
}

function validateOptionalDescription(
  raw: string | null | undefined,
): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > STRESS_NOTES_MAX_LENGTH) {
    throw new ValidationError(
      `La descripción no puede superar ${STRESS_NOTES_MAX_LENGTH} caracteres.`,
      { field: "description", maxLength: STRESS_NOTES_MAX_LENGTH },
    );
  }
  return trimmed;
}

function validateCrisisMonth(
  raw: string,
  field: "peakMonth" | "troughMonth",
  maxYearMonth?: YearMonth,
): YearMonth {
  const parsed = YearMonth.parse(raw);
  if (parsed.isBefore(MIN_CRISIS_YEAR_MONTH)) {
    throw new ValidationError(
      `El campo ${field} no puede ser anterior a ${MIN_CRISIS_YEAR_MONTH.toString()}.`,
      { field, value: raw },
    );
  }
  if (maxYearMonth !== undefined && parsed.isAfter(maxYearMonth)) {
    throw new ValidationError(
      `El campo ${field} no puede ser posterior al mes actual (${maxYearMonth.toString()}).`,
      { field, value: raw, maxYearMonth: maxYearMonth.toString() },
    );
  }
  return parsed;
}

function validateRequiredInt(params: {
  readonly value: number;
  readonly field: string;
  readonly min: number;
  readonly max: number;
  readonly message?: string;
}): number {
  if (
    !Number.isSafeInteger(params.value) ||
    params.value < params.min ||
    params.value > params.max
  ) {
    throw new ValidationError(
      params.message ??
        `El campo ${params.field} debe ser un entero entre ${params.min} y ${params.max}.`,
      {
        field: params.field,
        min: params.min,
        max: params.max,
        value: params.value,
      },
    );
  }
  return normalizeZero(params.value);
}

export function createCustomStressCrisis(
  params: CreateCustomStressCrisisParams,
): CustomStressCrisis {
  const name = validateCrisisName(params.name);
  const peak = validateCrisisMonth(
    params.peakMonth,
    "peakMonth",
    params.maxYearMonth,
  );
  const trough = validateCrisisMonth(
    params.troughMonth,
    "troughMonth",
    params.maxYearMonth,
  );

  if (trough.isBefore(peak)) {
    throw new ValidationError(
      "El mes valle debe ser igual o posterior al mes pico.",
      {
        field: "troughMonth",
        peakMonth: peak.toString(),
        troughMonth: trough.toString(),
      },
    );
  }

  const recoveryMonths = validateRequiredInt({
    value: params.recoveryMonths,
    field: "recoveryMonths",
    min: STRESS_RECOVERY_MONTHS_MIN,
    max: STRESS_RECOVERY_MONTHS_MAX,
  });

  const msciWorldDrawdownBps = validateRequiredInt({
    value: params.msciWorldDrawdownBps,
    field: "msciWorldDrawdownBps",
    min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    max: STRESS_MSCI_WORLD_DRAWDOWN_MAX_BPS,
    message:
      "La caída de MSCI World (EUR) debe ser un entero estrictamente negativo entre -9900 y -1.",
  });

  const balanced6040DrawdownBps = validateRequiredInt({
    value: params.balanced6040DrawdownBps,
    field: "balanced6040DrawdownBps",
    min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    max: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  });

  const bondEurDrawdownBps = validateRequiredInt({
    value: params.bondEurDrawdownBps,
    field: "bondEurDrawdownBps",
    min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    max: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  });

  const cashEurDrawdownBps = validateRequiredInt({
    value: params.cashEurDrawdownBps,
    field: "cashEurDrawdownBps",
    min: STRESS_CASH_DRAWDOWN_MIN_BPS,
    max: STRESS_CASH_DRAWDOWN_MAX_BPS,
  });

  const goldEurDrawdownBps = validateRequiredInt({
    value: params.goldEurDrawdownBps,
    field: "goldEurDrawdownBps",
    min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    max: STRESS_GOLD_DRAWDOWN_MAX_BPS,
  });

  const alternativesDrawdownBps = validateRequiredInt({
    value: params.alternativesDrawdownBps,
    field: "alternativesDrawdownBps",
    min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    max: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  });

  const timestamp = params.nowIso ?? params.updatedAt ?? params.createdAt ?? "";
  const createdAt = params.createdAt ?? timestamp;
  const updatedAt = params.updatedAt ?? timestamp;

  return {
    id: params.id,
    userId: params.userId,
    name,
    peakMonth: peak.toString(),
    troughMonth: trough.toString(),
    recoveryMonths,
    msciWorldDrawdownBps,
    balanced6040DrawdownBps,
    bondEurDrawdownBps,
    cashEurDrawdownBps,
    goldEurDrawdownBps,
    alternativesDrawdownBps,
    description: validateOptionalDescription(params.description),
    createdAt,
    updatedAt,
  };
}
