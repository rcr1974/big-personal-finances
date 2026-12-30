import {
  RETIREMENT_TARGET_AGE_MAX,
  type RetirementCorrectionLeversDto,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";

const LEVER_MIN_CENTS = 100;
const LEVER_MAX_EXTRA_CONTRIBUTION_CENTS = 5_000_000;
const LEVER_ROUNDING_STEP_CENTS = 500;

export type ScenarioSustainabilityPredicate = (
  candidate: RetirementScenarioParamsDto,
) => boolean;

function roundUpToStep(value: number, step: number): number {
  return Math.ceil(value / step) * step;
}

function binarySearchMinInt(
  lowStart: number,
  highStart: number,
  predicate: (candidateValue: number) => boolean,
): number | null {
  if (lowStart > highStart) {
    return null;
  }
  if (!predicate(highStart)) {
    return null;
  }
  let low = lowStart;
  let high = highStart;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (predicate(mid)) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }
  return low;
}

function findExtraMonthlyContributionCents(
  scenario: RetirementScenarioParamsDto,
  isSustainable: ScenarioSustainabilityPredicate,
): number | null {
  if (scenario.targetRetirementAge <= scenario.currentAge) {
    return null;
  }
  const minRequired = binarySearchMinInt(
    LEVER_MIN_CENTS,
    LEVER_MAX_EXTRA_CONTRIBUTION_CENTS,
    (extraCents) =>
      isSustainable({
        ...scenario,
        monthlyContributionCents:
          scenario.monthlyContributionCents + extraCents,
      }),
  );
  if (minRequired === null) {
    return null;
  }
  return Math.min(
    LEVER_MAX_EXTRA_CONTRIBUTION_CENTS,
    roundUpToStep(minRequired, LEVER_ROUNDING_STEP_CENTS),
  );
}

function findMonthlyExpenseReductionCents(
  scenario: RetirementScenarioParamsDto,
  isSustainable: ScenarioSustainabilityPredicate,
): number | null {
  const maxReduction = scenario.monthlyRetirementExpenseCents;
  if (maxReduction <= 0) {
    return null;
  }
  const minBound = Math.min(LEVER_MIN_CENTS, maxReduction);
  const minRequired = binarySearchMinInt(
    minBound,
    maxReduction,
    (reductionCents) =>
      isSustainable({
        ...scenario,
        monthlyRetirementExpenseCents: maxReduction - reductionCents,
      }),
  );
  if (minRequired === null) {
    return null;
  }
  return Math.min(
    maxReduction,
    roundUpToStep(minRequired, LEVER_ROUNDING_STEP_CENTS),
  );
}

function findExtraRetirementYears(
  scenario: RetirementScenarioParamsDto,
  isSustainable: ScenarioSustainabilityPredicate,
): number | null {
  const maxRetirementAge = Math.min(
    RETIREMENT_TARGET_AGE_MAX,
    scenario.horizonAge - 1,
  );
  const maxDelta = maxRetirementAge - scenario.targetRetirementAge;
  if (maxDelta < 1) {
    return null;
  }
  for (let delta = 1; delta <= maxDelta; delta += 1) {
    if (
      isSustainable({
        ...scenario,
        targetRetirementAge: scenario.targetRetirementAge + delta,
      })
    ) {
      return delta;
    }
  }
  return null;
}

export function computeCorrectionLevers(
  scenario: RetirementScenarioParamsDto,
  isSustainable: ScenarioSustainabilityPredicate,
): RetirementCorrectionLeversDto {
  return {
    extraMonthlyContributionCents: findExtraMonthlyContributionCents(
      scenario,
      isSustainable,
    ),
    monthlyExpenseReductionCents: findMonthlyExpenseReductionCents(
      scenario,
      isSustainable,
    ),
    extraRetirementYears: findExtraRetirementYears(scenario, isSustainable),
  };
}
