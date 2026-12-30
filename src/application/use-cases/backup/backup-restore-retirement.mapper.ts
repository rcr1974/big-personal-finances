import {
  createRetirementScenario,
  type RetirementScenario,
} from "@/domain/entities/RetirementScenario";
import type { BackupFileDto } from "@/shared/contracts/backup.contract";

export interface RestoredRetirementEntities {
  readonly retirementScenarios: RetirementScenario[];
}

export function mapRetirementBackupEntities(
  backup: BackupFileDto,
  userId: string,
): RestoredRetirementEntities {
  if (
    backup.schemaVersion !== 9 &&
    backup.schemaVersion !== 10 &&
    backup.schemaVersion !== 11
  ) {
    return {
      retirementScenarios: [],
    };
  }

  const retirementScenarios: RetirementScenario[] =
    backup.data.retirementScenarios.map((item) =>
      createRetirementScenario({
        id: item.id,
        userId,
        name: item.name,
        isDefault: item.isDefault,
        currentAge: item.currentAge,
        targetRetirementAge: item.targetRetirementAge,
        horizonAge: item.horizonAge,
        initialLiquidCapitalCents: item.initialLiquidCapitalCents,
        includeIlliquidAssets: item.includeIlliquidAssets,
        monthlyContributionCents: item.monthlyContributionCents,
        monthlyRetirementExpenseCents: item.monthlyRetirementExpenseCents,
        publicPensionMonthlyNetCents: item.publicPensionMonthlyNetCents,
        publicPensionStartAge: item.publicPensionStartAge,
        marketProfile: item.marketProfile,
        customRealReturnBps: item.customRealReturnBps,
        withdrawalTaxRateBps: item.withdrawalTaxRateBps,
        referenceInflationBps: item.referenceInflationBps,
        events: item.events.map((event) => ({ ...event })),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }),
    );

  return { retirementScenarios };
}
