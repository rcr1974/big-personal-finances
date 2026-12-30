import { createRetirementScenario } from "@/domain/entities/RetirementScenario";
import { ValidationError } from "@/domain/errors/DomainError";
import type { BackupFileV9Dto } from "@/shared/contracts/backup.contract";
import { MAX_RETIREMENT_SCENARIOS } from "@/shared/contracts/retirement.constants";

type RetirementBackupData = Pick<
  BackupFileV9Dto["data"],
  "retirementScenarios"
>;

const VALIDATION_PLACEHOLDER_USER_ID = "backup-validation";

export function validateRetirementSection(
  errors: string[],
  data: RetirementBackupData,
): void {
  const items = data.retirementScenarios;
  if (items.length > MAX_RETIREMENT_SCENARIOS) {
    errors.push(
      `Escenarios de jubilación: supera el máximo permitido de ${MAX_RETIREMENT_SCENARIOS} escenarios.`,
    );
  }

  const seenIds = new Set<string>();
  let defaultCount = 0;

  for (const item of items) {
    if (seenIds.has(item.id)) {
      errors.push(
        `Escenario de jubilación duplicado con id "${item.id}".`,
      );
    } else {
      seenIds.add(item.id);
    }

    if (item.isDefault) {
      defaultCount += 1;
    }

    try {
      createRetirementScenario({
        id: item.id,
        userId: VALIDATION_PLACEHOLDER_USER_ID,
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
        events: item.events,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        errors.push(`Escenario de jubilación "${item.id}": ${err.message}`);
      } else {
        throw err;
      }
    }
  }

  if (defaultCount > 1) {
    errors.push(
      "Escenarios de jubilación: no puede haber más de un escenario marcado como predeterminado.",
    );
  }
}
