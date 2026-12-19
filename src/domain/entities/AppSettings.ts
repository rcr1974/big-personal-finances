import { ValidationError } from "@/domain/errors/DomainError";

export const DEFAULT_CURRENCY = "EUR" as const;
export const DEFAULT_ANOMALY_THRESHOLD_PCT = 25;
export const DEFAULT_ANOMALY_ALERTS_ENABLED = true;
export const MIN_ANOMALY_THRESHOLD_PCT = 5;
export const MAX_ANOMALY_THRESHOLD_PCT = 100;

export interface AppSettings {
  readonly userId: string;
  readonly currency: string;
  readonly anomalyThresholdPct: number;
  readonly anomalyAlertsEnabled: boolean;
  readonly lastBackupAt: string | null;
  readonly updatedAt: string;
}

export interface UpdateAppSettingsChanges {
  readonly anomalyThresholdPct?: number | undefined;
  readonly anomalyAlertsEnabled?: boolean | undefined;
}

export function createDefaultAppSettings(
  userId: string,
  nowIso: string,
): AppSettings {
  return {
    userId,
    currency: DEFAULT_CURRENCY,
    anomalyThresholdPct: DEFAULT_ANOMALY_THRESHOLD_PCT,
    anomalyAlertsEnabled: DEFAULT_ANOMALY_ALERTS_ENABLED,
    lastBackupAt: null,
    updatedAt: nowIso,
  };
}

function validateAnomalyThresholdPct(value: number): number {
  if (
    !Number.isSafeInteger(value) ||
    value < MIN_ANOMALY_THRESHOLD_PCT ||
    value > MAX_ANOMALY_THRESHOLD_PCT
  ) {
    throw new ValidationError(
      `El umbral de variación debe ser un entero entre ${MIN_ANOMALY_THRESHOLD_PCT} y ${MAX_ANOMALY_THRESHOLD_PCT}.`,
      {
        field: "anomalyThresholdPct",
        min: MIN_ANOMALY_THRESHOLD_PCT,
        max: MAX_ANOMALY_THRESHOLD_PCT,
        value,
      },
    );
  }
  return value;
}

export function updateAppSettings(
  existing: AppSettings,
  changes: UpdateAppSettingsChanges,
  nowIso: string,
): AppSettings {
  const hasAnyChange =
    changes.anomalyThresholdPct !== undefined ||
    changes.anomalyAlertsEnabled !== undefined;

  if (!hasAnyChange) {
    throw new ValidationError(
      "Debe proporcionar al menos un ajuste para actualizar.",
    );
  }

  const anomalyThresholdPct =
    changes.anomalyThresholdPct !== undefined
      ? validateAnomalyThresholdPct(changes.anomalyThresholdPct)
      : existing.anomalyThresholdPct;

  const anomalyAlertsEnabled =
    changes.anomalyAlertsEnabled !== undefined
      ? changes.anomalyAlertsEnabled
      : existing.anomalyAlertsEnabled;

  return {
    ...existing,
    currency: DEFAULT_CURRENCY,
    anomalyThresholdPct,
    anomalyAlertsEnabled,
    updatedAt: nowIso,
  };
}
