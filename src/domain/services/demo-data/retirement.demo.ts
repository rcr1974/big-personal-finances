import {
  createRetirementScenario,
  type RetirementScenario,
} from "@/domain/entities/RetirementScenario";
import type { DemoBuildContext } from "./deterministic-ids";

export function buildDemoRetirementScenarios(
  ctx: DemoBuildContext,
): readonly RetirementScenario[] {
  const { userId, nowIso, id } = ctx;

  const scenarioWithAgreement = createRetirementScenario({
    id: id("demo:retirement:scenario:retiro_58_con_convenio"),
    userId,
    name: "Retiro 58 con convenio",
    isDefault: true,
    currentAge: 45,
    targetRetirementAge: 58,
    horizonAge: 92,
    initialLiquidCapitalCents: null,
    includeIlliquidAssets: false,
    monthlyContributionCents: 120_000,
    monthlyRetirementExpenseCents: 240_000,
    publicPensionMonthlyNetCents: 195_650,
    publicPensionStartAge: 65,
    marketProfile: "base",
    customRealReturnBps: null,
    withdrawalTaxRateBps: 1900,
    referenceInflationBps: 200,
    events: [
      {
        id: id("demo:retirement:event:con_convenio:paro"),
        name: "Prestación por desempleo",
        kind: "income",
        frequency: "monthly",
        templateKey: "unemployment",
        amountCents: 110_000,
        startAge: 58,
        endAge: 60,
        isInflationIndexed: false,
      },
      {
        id: id("demo:retirement:event:con_convenio:ss"),
        name: "Convenio Especial SS",
        kind: "expense",
        frequency: "monthly",
        templateKey: "ss_special_agreement",
        amountCents: 45_000,
        startAge: 60,
        endAge: 65,
        isInflationIndexed: true,
      },
    ],
    nowIso,
  });

  const scenarioWithoutAgreement = createRetirementScenario({
    id: id("demo:retirement:scenario:retiro_58_sin_convenio"),
    userId,
    name: "Retiro 58 sin convenio",
    isDefault: false,
    currentAge: 45,
    targetRetirementAge: 58,
    horizonAge: 92,
    initialLiquidCapitalCents: null,
    includeIlliquidAssets: false,
    monthlyContributionCents: 120_000,
    monthlyRetirementExpenseCents: 240_000,
    publicPensionMonthlyNetCents: 165_000,
    publicPensionStartAge: 65,
    marketProfile: "base",
    customRealReturnBps: null,
    withdrawalTaxRateBps: 1900,
    referenceInflationBps: 200,
    events: [
      {
        id: id("demo:retirement:event:sin_convenio:paro"),
        name: "Prestación por desempleo",
        kind: "income",
        frequency: "monthly",
        templateKey: "unemployment",
        amountCents: 110_000,
        startAge: 58,
        endAge: 60,
        isInflationIndexed: false,
      },
    ],
    nowIso,
  });

  return [scenarioWithAgreement, scenarioWithoutAgreement];
}
