import type { CustomStressCrisis } from "@/domain/entities/CustomStressCrisis";
import type { stressTestCustomCrises } from "@/infrastructure/persistence/drizzle/schema";

export type CustomStressCrisisRow = typeof stressTestCustomCrises.$inferSelect;
export type NewCustomStressCrisisRow =
  typeof stressTestCustomCrises.$inferInsert;

export function mapRowToCustomStressCrisis(
  row: CustomStressCrisisRow,
): CustomStressCrisis {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    peakMonth: row.peakMonth,
    troughMonth: row.troughMonth,
    recoveryMonths: row.recoveryMonths,
    msciWorldDrawdownBps: row.msciWorldDrawdownBps,
    balanced6040DrawdownBps: row.balanced6040DrawdownBps,
    bondEurDrawdownBps: row.bondEurDrawdownBps,
    cashEurDrawdownBps: row.cashEurDrawdownBps,
    goldEurDrawdownBps: row.goldEurDrawdownBps,
    alternativesDrawdownBps: row.alternativesDrawdownBps,
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapCustomStressCrisisToRow(
  userId: string,
  crisis: CustomStressCrisis,
): NewCustomStressCrisisRow {
  return {
    id: crisis.id,
    userId,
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
  };
}
