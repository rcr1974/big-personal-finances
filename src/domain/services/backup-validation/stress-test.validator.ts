import { createCustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import { createStressTestAssumption } from "@/domain/entities/StressTestAssumption";
import { ValidationError } from "@/domain/errors/DomainError";
import type { BackupFileV7Dto } from "@/shared/contracts/backup.contract";

type StressTestBackupData = Pick<
  BackupFileV7Dto["data"],
  "stressTestAssumptions" | "stressTestCustomCrises"
>;

interface StressTestReferenceContext {
  readonly vehicleIds: ReadonlySet<string>;
}

const VALIDATION_PLACEHOLDER_USER_ID = "backup-validation";

function validateStressAssumptions(
  errors: string[],
  items: StressTestBackupData["stressTestAssumptions"],
  vehicleIds: ReadonlySet<string>,
): void {
  const seenAssumptionIds = new Set<string>();
  const seenVehicleIds = new Set<string>();

  for (const item of items) {
    if (seenAssumptionIds.has(item.id)) {
      errors.push(`Supuesto de test de estrés duplicado con id "${item.id}".`);
    } else {
      seenAssumptionIds.add(item.id);
    }

    if (!vehicleIds.has(item.vehicleId)) {
      errors.push(
        `Supuesto de test de estrés "${item.id}" referencia un vehículo inexistente ("${item.vehicleId}").`,
      );
    }

    if (seenVehicleIds.has(item.vehicleId)) {
      errors.push(
        `Supuesto de test de estrés duplicado para el vehículo "${item.vehicleId}".`,
      );
    } else {
      seenVehicleIds.add(item.vehicleId);
    }

    try {
      createStressTestAssumption({
        id: item.id,
        userId: VALIDATION_PLACEHOLDER_USER_ID,
        vehicleId: item.vehicleId,
        mode: item.mode,
        proxyKey: item.proxyKey,
        manualSensitivityBps: item.manualSensitivityBps,
        manualCrisisShockBps: item.manualCrisisShockBps,
        notes: item.notes,
        updatedAt: item.updatedAt,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`Supuesto de test de estrés "${item.id}": ${err.message}`);
      } else {
        throw err;
      }
    }
  }
}

function validateCustomCrises(
  errors: string[],
  items: StressTestBackupData["stressTestCustomCrises"],
): void {
  const seenCrisisIds = new Set<string>();

  for (const crisis of items) {
    if (seenCrisisIds.has(crisis.id)) {
      errors.push(`Crisis personalizada duplicada con id "${crisis.id}".`);
    } else {
      seenCrisisIds.add(crisis.id);
    }

    try {
      createCustomStressCrisis({
        id: crisis.id,
        userId: VALIDATION_PLACEHOLDER_USER_ID,
        name: crisis.name,
        peakMonth: crisis.peakMonth,
        troughMonth: crisis.troughMonth,
        recoveryMonths: crisis.recoveryMonths,
        msciWorldDrawdownBps: crisis.msciWorldDrawdownBps,
        balanced6040DrawdownBps: crisis.balanced6040DrawdownBps,
        bondEurDrawdownBps: crisis.bondEurDrawdownBps,
        cashEurDrawdownBps: crisis.cashEurDrawdownBps,
        goldEurDrawdownBps: crisis.goldEurDrawdownBps,
        alternativesDrawdownBps: crisis.alternativesDrawdownBps,
        description: crisis.description,
        createdAt: crisis.createdAt,
        updatedAt: crisis.updatedAt,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`Crisis personalizada "${crisis.id}": ${err.message}`);
      } else {
        throw err;
      }
    }
  }
}

export function validateStressTestSection(
  errors: string[],
  data: StressTestBackupData,
  refs: StressTestReferenceContext,
): void {
  validateStressAssumptions(errors, data.stressTestAssumptions, refs.vehicleIds);
  validateCustomCrises(errors, data.stressTestCustomCrises);
}
