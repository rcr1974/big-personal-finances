import { ValidationError } from "@/domain/errors/DomainError";
import {
  StressTestEstimationModeSchema,
  StressTestProxyKeySchema,
  type StressTestEstimationMode,
  type StressTestProxyKey,
} from "@/shared/contracts/enums.contract";
import {
  STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  STRESS_CRISIS_DRAWDOWN_MIN_BPS,
  STRESS_MANUAL_SENSITIVITY_MAX_BPS,
  STRESS_MANUAL_SENSITIVITY_MIN_BPS,
  STRESS_NOTES_MAX_LENGTH,
  type StressTestAssumptionDto,
} from "@/shared/contracts/stress-test.contract";
import { normalizeZero } from "@/shared/formatters";

export interface StressTestAssumption {
  readonly id: string;
  readonly userId: string;
  readonly vehicleId: string;
  readonly mode: StressTestEstimationMode;
  readonly proxyKey: StressTestProxyKey | null;
  readonly manualSensitivityBps: number | null;
  readonly manualCrisisShockBps: number | null;
  readonly notes: string | null;
  readonly updatedAt: string;
}

export interface CreateStressTestAssumptionParams {
  readonly id: string;
  readonly userId: string;
  readonly vehicleId: string;
  readonly mode: StressTestEstimationMode;
  readonly proxyKey?: StressTestProxyKey | null | undefined;
  readonly manualSensitivityBps?: number | null | undefined;
  readonly manualCrisisShockBps?: number | null | undefined;
  readonly notes?: string | null | undefined;
  readonly updatedAt: string;
}

function normalizeOptionalNotes(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > STRESS_NOTES_MAX_LENGTH) {
    throw new ValidationError(
      `Las notas no pueden superar ${STRESS_NOTES_MAX_LENGTH} caracteres.`,
      { field: "notes", maxLength: STRESS_NOTES_MAX_LENGTH },
    );
  }
  return trimmed;
}

function validateOptionalProxyKey(
  raw: StressTestProxyKey | null | undefined,
): StressTestProxyKey | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const parsed = StressTestProxyKeySchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError("Proxy de categoría no válido.", {
      field: "proxyKey",
      value: raw,
    });
  }
  return parsed.data;
}

function validateOptionalBoundedInt(params: {
  readonly value: number | null | undefined;
  readonly field: string;
  readonly min: number;
  readonly max: number;
}): number | null {
  if (params.value === undefined || params.value === null) {
    return null;
  }
  if (
    !Number.isSafeInteger(params.value) ||
    params.value < params.min ||
    params.value > params.max
  ) {
    throw new ValidationError(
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

export function createStressTestAssumption(
  params: CreateStressTestAssumptionParams,
): StressTestAssumption {
  if (params.vehicleId.trim().length === 0) {
    throw new ValidationError("El identificador del vehículo es obligatorio.", {
      field: "vehicleId",
    });
  }

  const parsedMode = StressTestEstimationModeSchema.safeParse(params.mode);
  if (!parsedMode.success) {
    throw new ValidationError("Modo de estimación no válido.", {
      field: "mode",
      value: params.mode,
    });
  }

  const mode = parsedMode.data;
  const proxyKey = validateOptionalProxyKey(params.proxyKey);
  const manualSensitivityBps = validateOptionalBoundedInt({
    value: params.manualSensitivityBps,
    field: "manualSensitivityBps",
    min: STRESS_MANUAL_SENSITIVITY_MIN_BPS,
    max: STRESS_MANUAL_SENSITIVITY_MAX_BPS,
  });
  const manualCrisisShockBps = validateOptionalBoundedInt({
    value: params.manualCrisisShockBps,
    field: "manualCrisisShockBps",
    min: STRESS_CRISIS_DRAWDOWN_MIN_BPS,
    max: STRESS_CRISIS_DRAWDOWN_MAX_BPS,
  });

  if (mode === "proxy" && proxyKey === null) {
    throw new ValidationError(
      "El proxy de categoría es obligatorio cuando el modo es proxy.",
      { field: "proxyKey", mode },
    );
  }

  if (mode === "manual") {
    if (manualSensitivityBps === null) {
      throw new ValidationError(
        "La sensibilidad manual es obligatoria cuando el modo es manual.",
        { field: "manualSensitivityBps", mode },
      );
    }
    if (manualCrisisShockBps === null) {
      throw new ValidationError(
        "La caída manual en crisis es obligatoria cuando el modo es manual.",
        { field: "manualCrisisShockBps", mode },
      );
    }
  }

  return {
    id: params.id,
    userId: params.userId,
    vehicleId: params.vehicleId,
    mode,
    proxyKey,
    manualSensitivityBps,
    manualCrisisShockBps,
    notes: normalizeOptionalNotes(params.notes),
    updatedAt: params.updatedAt,
  };
}

export function mapStressTestAssumptionToDto(
  entity: StressTestAssumption,
): StressTestAssumptionDto {
  return {
    id: entity.id,
    vehicleId: entity.vehicleId,
    mode: entity.mode,
    proxyKey: entity.proxyKey,
    manualSensitivityBps: entity.manualSensitivityBps,
    manualCrisisShockBps: entity.manualCrisisShockBps,
    notes: entity.notes,
    updatedAt: entity.updatedAt,
  };
}
