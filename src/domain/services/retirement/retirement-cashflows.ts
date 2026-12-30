import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import type { RetirementPhase } from "@/shared/contracts/enums.contract";
import type {
  CashFlowEventDto,
  RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import type { RetirementPatrimonialSnapshot } from "./retirement-defaults";
import {
  discountNonIndexedAmountCents,
  scaleCostBasisForCapitalOverride,
} from "./retirement-math";

export interface InitialCapitalResolution {
  readonly initialCapitalCents: number;
  readonly initialCostBasisCents: number;
}

export interface MonthCashFlowBreakdown {
  readonly contributionCents: number;
  readonly baseExpenseCents: number;
  readonly pensionCents: number;
  readonly eventsNetCents: number;
  readonly netCashFlowCents: number;
}

export function resolveInitialCapital(
  scenario: RetirementScenarioParamsDto,
  snapshot: RetirementPatrimonialSnapshot,
): InitialCapitalResolution {
  const liquidCapitalCents =
    scenario.initialLiquidCapitalCents ?? snapshot.initialLiquidCapitalCents;
  const liquidCostBasisCents =
    scenario.initialLiquidCapitalCents === null
      ? snapshot.initialLiquidCostBasisCents
      : scaleCostBasisForCapitalOverride({
          observedCapitalCents: snapshot.initialLiquidCapitalCents,
          observedCostBasisCents: snapshot.initialLiquidCostBasisCents,
          overrideCapitalCents: scenario.initialLiquidCapitalCents,
        });

  if (!scenario.includeIlliquidAssets) {
    return {
      initialCapitalCents: liquidCapitalCents,
      initialCostBasisCents: liquidCostBasisCents,
    };
  }

  return {
    initialCapitalCents: Math.min(
      MAX_SAFE_CENTS,
      liquidCapitalCents + snapshot.illiquidAssetsCents,
    ),
    initialCostBasisCents: Math.min(
      MAX_SAFE_CENTS,
      liquidCostBasisCents + snapshot.initialIlliquidCostBasisCents,
    ),
  };
}

export function resolvePhaseForAge(
  age: number,
  targetRetirementAge: number,
  publicPensionStartAge: number,
): RetirementPhase {
  if (age < targetRetirementAge) {
    return "accumulation";
  }
  if (age < publicPensionStartAge) {
    return "bridge";
  }
  return "pension";
}

function isEventActiveInMonth(
  event: CashFlowEventDto,
  age: number,
  monthIndex: number,
): boolean {
  if (event.frequency === "one_time") {
    return age === event.startAge && monthIndex === 0;
  }
  if (event.endAge === null) {
    return false;
  }
  if (event.endAge === event.startAge) {
    return age === event.startAge;
  }
  return age >= event.startAge && age < event.endAge;
}

function computeMonthEvents(
  scenario: RetirementScenarioParamsDto,
  age: number,
  monthIndex: number,
): { readonly incomeCents: number; readonly expenseCents: number } {
  let incomeCents = 0;
  let expenseCents = 0;
  const yearsElapsed = Math.max(0, age - scenario.currentAge);

  for (const event of scenario.events) {
    if (!isEventActiveInMonth(event, age, monthIndex)) {
      continue;
    }
    const effectiveAmount = event.isInflationIndexed
      ? event.amountCents
      : discountNonIndexedAmountCents(
          event.amountCents,
          scenario.referenceInflationBps,
          yearsElapsed,
        );
    if (event.kind === "income") {
      incomeCents += effectiveAmount;
    } else {
      expenseCents += effectiveAmount;
    }
  }

  return { incomeCents, expenseCents };
}

export function computeMonthCashFlows(
  scenario: RetirementScenarioParamsDto,
  age: number,
  monthIndex: number,
): MonthCashFlowBreakdown {
  const contributionCents =
    age < scenario.targetRetirementAge ? scenario.monthlyContributionCents : 0;
  const baseExpenseCents =
    age >= scenario.targetRetirementAge
      ? scenario.monthlyRetirementExpenseCents
      : 0;
  const pensionCents =
    age >= scenario.publicPensionStartAge
      ? scenario.publicPensionMonthlyNetCents
      : 0;
  const monthEvents = computeMonthEvents(scenario, age, monthIndex);
  const eventsNetCents = monthEvents.incomeCents - monthEvents.expenseCents;
  const netCashFlowCents =
    contributionCents +
    pensionCents +
    monthEvents.incomeCents -
    baseExpenseCents -
    monthEvents.expenseCents;

  return {
    contributionCents,
    baseExpenseCents,
    pensionCents,
    eventsNetCents,
    netCashFlowCents,
  };
}
