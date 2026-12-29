import type { CustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import type { StressTestAssumption } from "@/domain/entities/StressTestAssumption";
import type {
  CustomStressCrisisDto,
  StressTestAssumptionDto,
} from "@/shared/contracts/stress-test.contract";

export function toStressTestAssumptionDto(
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

export function toCustomStressCrisisDto(
  entity: CustomStressCrisis,
): CustomStressCrisisDto {
  return {
    id: entity.id,
    name: entity.name,
    peakMonth: entity.peakMonth,
    troughMonth: entity.troughMonth,
    recoveryMonths: entity.recoveryMonths,
    msciWorldDrawdownBps: entity.msciWorldDrawdownBps,
    balanced6040DrawdownBps: entity.balanced6040DrawdownBps,
    bondEurDrawdownBps: entity.bondEurDrawdownBps,
    cashEurDrawdownBps: entity.cashEurDrawdownBps,
    goldEurDrawdownBps: entity.goldEurDrawdownBps,
    alternativesDrawdownBps: entity.alternativesDrawdownBps,
    description: entity.description,
    createdAt: entity.createdAt,
    updatedAt: entity.updatedAt,
  };
}
