import type { StressTestAssumption } from "@/domain/entities/StressTestAssumption";
import type { stressTestAssumptions } from "@/infrastructure/persistence/drizzle/schema";

export type StressTestAssumptionRow = typeof stressTestAssumptions.$inferSelect;
export type NewStressTestAssumptionRow =
  typeof stressTestAssumptions.$inferInsert;

export function mapRowToStressTestAssumption(
  row: StressTestAssumptionRow,
): StressTestAssumption {
  return {
    id: row.id,
    userId: row.userId,
    vehicleId: row.vehicleId,
    mode: row.mode,
    proxyKey: row.proxyKey,
    manualSensitivityBps: row.manualSensitivityBps,
    manualCrisisShockBps: row.manualCrisisShockBps,
    notes: row.notes,
    updatedAt: row.updatedAt,
  };
}

export function mapStressTestAssumptionToRow(
  userId: string,
  assumption: StressTestAssumption,
): NewStressTestAssumptionRow {
  return {
    id: assumption.id,
    userId,
    vehicleId: assumption.vehicleId,
    mode: assumption.mode,
    proxyKey: assumption.proxyKey,
    manualSensitivityBps: assumption.manualSensitivityBps,
    manualCrisisShockBps: assumption.manualCrisisShockBps,
    notes: assumption.notes,
    updatedAt: assumption.updatedAt,
  };
}
