import type {
  CustomStressCrisis,
  StressTestAssumption,
} from "@/domain/entities";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

export interface RestoredStressTestEntities {
  readonly stressTestAssumptions: StressTestAssumption[];
  readonly stressTestCustomCrises: CustomStressCrisis[];
}

function normalizeOptionalTrimmed(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalZero(value: number | null): number | null {
  if (value === null) {
    return null;
  }
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) || value === 0 ? 0 : value;
}

export function mapStressTestBackupEntities(
  backup: BackupFileDto,
  userId: string,
): RestoredStressTestEntities {
  if (backup.schemaVersion !== 7) {
    return {
      stressTestAssumptions: [],
      stressTestCustomCrises: [],
    };
  }

  const stressTestAssumptions: StressTestAssumption[] =
    backup.data.stressTestAssumptions.map((item) => ({
      ...item,
      manualSensitivityBps: normalizeOptionalZero(item.manualSensitivityBps),
      manualCrisisShockBps: normalizeOptionalZero(item.manualCrisisShockBps),
      notes: normalizeOptionalTrimmed(item.notes),
      userId,
    }));

  const stressTestCustomCrises: CustomStressCrisis[] =
    backup.data.stressTestCustomCrises.map((item) => ({
      ...item,
      name: item.name.trim(),
      msciWorldDrawdownBps: normalizeZero(item.msciWorldDrawdownBps),
      balanced6040DrawdownBps: normalizeZero(item.balanced6040DrawdownBps),
      bondEurDrawdownBps: normalizeZero(item.bondEurDrawdownBps),
      cashEurDrawdownBps: normalizeZero(item.cashEurDrawdownBps),
      goldEurDrawdownBps: normalizeZero(item.goldEurDrawdownBps),
      alternativesDrawdownBps: normalizeZero(item.alternativesDrawdownBps),
      description: normalizeOptionalTrimmed(item.description),
      userId,
    }));

  return {
    stressTestAssumptions,
    stressTestCustomCrises,
  };
}
