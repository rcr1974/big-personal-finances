import { z } from "zod";
import type {
  CashFlowEvent,
  RetirementScenario,
} from "@/domain/entities/RetirementScenario";
import { ValidationError } from "@/domain/errors/DomainError";
import type { retirementScenarios } from "@/infrastructure/persistence/drizzle/schema";
import { CashFlowEventSchema } from "@/shared/contracts/retirement-scenario.contract";

export type RetirementScenarioRow = typeof retirementScenarios.$inferSelect;
export type NewRetirementScenarioRow = typeof retirementScenarios.$inferInsert;

const StoredCashFlowEventsSchema = z.array(CashFlowEventSchema);

function parseEventsJson(rawJson: string, scenarioId: string): CashFlowEvent[] {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch {
    throw new ValidationError(
      `events_json corrupto en el escenario de jubilación "${scenarioId}".`,
      { scenarioId },
    );
  }

  const parsed = StoredCashFlowEventsSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(
      `events_json inválido en el escenario de jubilación "${scenarioId}".`,
      { scenarioId },
    );
  }
  return parsed.data;
}

export function mapRowToRetirementScenario(
  row: RetirementScenarioRow,
): RetirementScenario {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    isDefault: row.isDefault,
    currentAge: row.currentAge,
    targetRetirementAge: row.targetRetirementAge,
    horizonAge: row.horizonAge,
    initialLiquidCapitalCents: row.initialLiquidCapitalCents,
    includeIlliquidAssets: row.includeIlliquidAssets,
    monthlyContributionCents: row.monthlyContributionCents,
    monthlyRetirementExpenseCents: row.monthlyRetirementExpenseCents,
    publicPensionMonthlyNetCents: row.publicPensionMonthlyNetCents,
    publicPensionStartAge: row.publicPensionStartAge,
    marketProfile: row.marketProfile,
    customRealReturnBps: row.customRealReturnBps,
    withdrawalTaxRateBps: row.withdrawalTaxRateBps,
    referenceInflationBps: row.referenceInflationBps,
    events: parseEventsJson(row.eventsJson, row.id),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function mapRetirementScenarioToRow(
  userId: string,
  scenario: RetirementScenario,
): NewRetirementScenarioRow {
  return {
    id: scenario.id,
    userId,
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
    eventsJson: JSON.stringify(scenario.events),
    createdAt: scenario.createdAt,
    updatedAt: scenario.updatedAt,
  };
}
