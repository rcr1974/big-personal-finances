import type { RetirementScenario } from "@/domain/entities/RetirementScenario";
import type { RetirementScenarioDto } from "@/shared/contracts/retirement.contract";

export function toRetirementScenarioDto(
  scenario: RetirementScenario,
): RetirementScenarioDto {
  return {
    id: scenario.id,
    name: scenario.name,
    isDefault: scenario.isDefault,
    currentAge: scenario.currentAge,
    targetRetirementAge: scenario.targetRetirementAge,
    horizonAge: scenario.horizonAge,
    initialLiquidCapitalCents: scenario.initialLiquidCapitalCents,
    includeIlliquidAssets: scenario.includeIlliquidAssets,
    monthlyContributionCents: scenario.monthlyContributionCents,
    monthlyRetirementExpenseCents: scenario.monthlyRetirementExpenseCents,
    publicPensionMonthlyNetCents: scenario.publicPensionMonthlyNetCents,
    publicPensionStartAge: scenario.publicPensionStartAge,
    marketProfile: scenario.marketProfile,
    customRealReturnBps: scenario.customRealReturnBps,
    withdrawalTaxRateBps: scenario.withdrawalTaxRateBps,
    referenceInflationBps: scenario.referenceInflationBps,
    events: scenario.events.map((event) => ({ ...event })),
    createdAt: scenario.createdAt,
    updatedAt: scenario.updatedAt,
  };
}
