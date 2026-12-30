import type { YearMonth } from "@/domain/value-objects/YearMonth";
import { MAX_SAFE_CENTS } from "@/shared/contracts/common.contract";
import type { RetirementPhase } from "@/shared/contracts/enums.contract";
import type {
  EvaluateRetirementResponseDto,
  RetirementAnnualPointDto,
  RetirementScenarioParamsDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { normalizeZero } from "@/shared/formatters";
import {
  computeMonthCashFlows,
  resolveInitialCapital,
  resolvePhaseForAge,
} from "./retirement-cashflows";
import type { RetirementPatrimonialSnapshot } from "./retirement-defaults";
import {
  buildRetirementDiagnostic,
  computeComparisonDelta,
} from "./retirement-diagnostic";
import { computeCorrectionLevers } from "./retirement-levers";
import {
  MONTHS_PER_YEAR,
  applyMonthlyGrowthCents,
  clampInt,
  computeMonthlyRealReturnRate,
  computeMonthlyWithdrawal,
  computeRatioBps,
} from "./retirement-math";
import { resolveScenarioReturnAssumptions } from "./retirement-presets";

export interface ProjectRetirementScenarioParams {
  readonly scenario: RetirementScenarioParamsDto;
  readonly snapshot: RetirementPatrimonialSnapshot;
}

export interface EvaluateRetirementScenariosParams {
  readonly asOfMonth: YearMonth;
  readonly scenarioA: RetirementScenarioParamsDto;
  readonly scenarioB?: RetirementScenarioParamsDto | null | undefined;
  readonly snapshot: RetirementPatrimonialSnapshot;
}

interface SimulationState {
  capitalCents: number;
  costBasisCents: number;
  depletionAge: number | null;
  totalEstimatedTaxCents: number;
  bridgeYearsCount: number;
  totalBridgeNetDeficitCents: bigint;
  peakSwrBridgeBps: number | null;
  peakSwrPostPensionBps: number | null;
}

interface CoreSimulationOutput {
  readonly annualSeries: RetirementAnnualPointDto[];
  readonly capitalAtRetirementCents: number;
  readonly finalCapitalCents: number;
  readonly totalEstimatedTaxCents: number;
  readonly depletionAge: number | null;
  readonly bridgeYearsCount: number;
  readonly totalBridgeNetDeficitCents: bigint;
  readonly peakSwrBridgeBps: number | null;
  readonly peakSwrPostPensionBps: number | null;
}

function addCappedNonNegative(current: number, delta: number): number {
  return Math.min(MAX_SAFE_CENTS, current + delta);
}

function addCappedSigned(current: number, delta: number): number {
  return clampInt(current + delta, -MAX_SAFE_CENTS, MAX_SAFE_CENTS);
}

function simulateYear(params: {
  readonly scenario: RetirementScenarioParamsDto;
  readonly age: number;
  readonly phase: RetirementPhase;
  readonly monthlyRate: number;
  readonly state: SimulationState;
}): RetirementAnnualPointDto {
  const { scenario, age, phase, monthlyRate, state } = params;
  const startingCapitalCents = state.capitalCents;

  let annualContributionCents = 0;
  let annualBaseExpenseCents = 0;
  let annualPensionCents = 0;
  let annualEventsNetCents = 0;
  let annualNetWithdrawalCents = 0;
  let annualGrossWithdrawalCents = 0;
  let annualEstimatedTaxCents = 0;
  let annualGrowthCents = 0;

  for (let monthIndex = 0; monthIndex < MONTHS_PER_YEAR; monthIndex += 1) {
    const flows = computeMonthCashFlows(scenario, age, monthIndex);
    annualContributionCents = addCappedNonNegative(annualContributionCents, flows.contributionCents);
    annualBaseExpenseCents = addCappedNonNegative(annualBaseExpenseCents, flows.baseExpenseCents);
    annualPensionCents = addCappedNonNegative(annualPensionCents, flows.pensionCents);
    annualEventsNetCents = addCappedSigned(annualEventsNetCents, flows.eventsNetCents);

    if (flows.netCashFlowCents >= 0) {
      state.capitalCents = addCappedNonNegative(state.capitalCents, flows.netCashFlowCents);
      state.costBasisCents = addCappedNonNegative(state.costBasisCents, flows.netCashFlowCents);
    } else {
      const netNeededCents = -flows.netCashFlowCents;
      if (phase === "bridge") {
        state.totalBridgeNetDeficitCents += BigInt(netNeededCents);
      }
      const withdrawal = computeMonthlyWithdrawal({
        capitalCents: state.capitalCents,
        costBasisCents: state.costBasisCents,
        netNeededCents,
        withdrawalTaxRateBps: scenario.withdrawalTaxRateBps,
      });
      if (withdrawal.depleted && state.depletionAge === null) {
        state.depletionAge = age;
      }
      state.capitalCents = withdrawal.nextCapitalCents;
      state.costBasisCents = withdrawal.nextCostBasisCents;
      annualNetWithdrawalCents = addCappedNonNegative(annualNetWithdrawalCents, withdrawal.netWithdrawalCents);
      annualGrossWithdrawalCents = addCappedNonNegative(annualGrossWithdrawalCents, withdrawal.grossWithdrawalCents);
      annualEstimatedTaxCents = addCappedNonNegative(annualEstimatedTaxCents, withdrawal.estimatedTaxCents);
      state.totalEstimatedTaxCents = addCappedNonNegative(state.totalEstimatedTaxCents, withdrawal.estimatedTaxCents);
    }

    const growth = applyMonthlyGrowthCents(state.capitalCents, monthlyRate);
    state.capitalCents = growth.nextCapitalCents;
    annualGrowthCents = addCappedSigned(annualGrowthCents, growth.growthCents);
  }

  const realWithdrawalRateBps =
    age >= scenario.targetRetirementAge && startingCapitalCents > 0
      ? computeRatioBps(annualGrossWithdrawalCents, startingCapitalCents)
      : null;

  return {
    age,
    phase,
    startingCapitalCents,
    annualContributionCents,
    annualBaseExpenseCents,
    annualPensionCents,
    annualEventsNetCents: normalizeZero(annualEventsNetCents),
    annualNetWithdrawalCents,
    annualGrossWithdrawalCents,
    annualEstimatedTaxCents,
    annualGrowthCents: normalizeZero(annualGrowthCents),
    endingCapitalCents: state.capitalCents,
    endingCostBasisCents: state.costBasisCents,
    realWithdrawalRateBps,
  };
}

function updatePeakSwr(
  currentPeak: number | null,
  candidate: number | null,
): number | null {
  if (candidate === null) {
    return currentPeak;
  }
  return currentPeak === null ? candidate : Math.max(currentPeak, candidate);
}

function runCoreSimulation(params: {
  readonly scenario: RetirementScenarioParamsDto;
  readonly initialCapitalCents: number;
  readonly initialCostBasisCents: number;
  readonly effectiveRealReturnBps: number;
}): CoreSimulationOutput {
  const {
    scenario,
    initialCapitalCents,
    initialCostBasisCents,
    effectiveRealReturnBps,
  } = params;
  const monthlyRate = computeMonthlyRealReturnRate(effectiveRealReturnBps);

  const state: SimulationState = {
    capitalCents: initialCapitalCents,
    costBasisCents: initialCostBasisCents,
    depletionAge: null,
    totalEstimatedTaxCents: 0,
    bridgeYearsCount: 0,
    totalBridgeNetDeficitCents: 0n,
    peakSwrBridgeBps: null,
    peakSwrPostPensionBps: null,
  };

  const annualSeries: RetirementAnnualPointDto[] = [];
  let capitalAtRetirementCents = initialCapitalCents;

  for (let age = scenario.currentAge; age <= scenario.horizonAge; age += 1) {
    const phase = resolvePhaseForAge(
      age,
      scenario.targetRetirementAge,
      scenario.publicPensionStartAge,
    );
    if (phase === "bridge") {
      state.bridgeYearsCount += 1;
    }
    const row = simulateYear({ scenario, age, phase, monthlyRate, state });
    if (age === scenario.targetRetirementAge) {
      capitalAtRetirementCents = row.startingCapitalCents;
    }
    if (phase === "bridge") {
      state.peakSwrBridgeBps = updatePeakSwr(
        state.peakSwrBridgeBps,
        row.realWithdrawalRateBps,
      );
    } else if (phase === "pension") {
      state.peakSwrPostPensionBps = updatePeakSwr(
        state.peakSwrPostPensionBps,
        row.realWithdrawalRateBps,
      );
    }
    annualSeries.push(row);
  }

  return {
    annualSeries,
    capitalAtRetirementCents,
    finalCapitalCents: state.capitalCents,
    totalEstimatedTaxCents: state.totalEstimatedTaxCents,
    depletionAge: state.depletionAge,
    bridgeYearsCount: state.bridgeYearsCount,
    totalBridgeNetDeficitCents: state.totalBridgeNetDeficitCents,
    peakSwrBridgeBps: state.peakSwrBridgeBps,
    peakSwrPostPensionBps: state.peakSwrPostPensionBps,
  };
}

export class RetirementProjectionCalculator {
  static projectScenario(
    params: ProjectRetirementScenarioParams,
  ): RetirementScenarioProjectionDto {
    const { scenario, snapshot } = params;
    const { initialCapitalCents, initialCostBasisCents } =
      resolveInitialCapital(scenario, snapshot);
    const returnAssumptions = resolveScenarioReturnAssumptions({
      exposure: snapshot.exposure,
      includeIlliquidAssets: scenario.includeIlliquidAssets,
      marketProfile: scenario.marketProfile,
      customRealReturnBps: scenario.customRealReturnBps,
    });

    const simulation = runCoreSimulation({
      scenario,
      initialCapitalCents,
      initialCostBasisCents,
      effectiveRealReturnBps: returnAssumptions.effectiveRealReturnBps,
    });

    const isSustainable = simulation.depletionAge === null;
    const levers = isSustainable
      ? null
      : computeCorrectionLevers(scenario, (candidate) => {
          const check = runCoreSimulation({
            scenario: candidate,
            initialCapitalCents,
            initialCostBasisCents,
            effectiveRealReturnBps: returnAssumptions.effectiveRealReturnBps,
          });
          return check.depletionAge === null;
        });

    const diagnostic = buildRetirementDiagnostic({
      horizonAge: scenario.horizonAge,
      monthlyRetirementExpenseCents: scenario.monthlyRetirementExpenseCents,
      finalCapitalCents: simulation.finalCapitalCents,
      depletionAge: simulation.depletionAge,
      levers,
      bridgeYearsCount: simulation.bridgeYearsCount,
      safetyBucketCents: snapshot.safetyBucketCents,
      totalBridgeNetDeficitCents: simulation.totalBridgeNetDeficitCents,
      peakSwrBridgeBps: simulation.peakSwrBridgeBps,
      peakSwrPostPensionBps: simulation.peakSwrPostPensionBps,
      survivalProbabilityBps: null,
    });

    return {
      initialCapitalCents,
      initialCostBasisCents,
      effectiveRealReturnBps: returnAssumptions.effectiveRealReturnBps,
      annualVolatilityBps: returnAssumptions.annualVolatilityBps,
      returnSource: returnAssumptions.returnSource,
      withdrawalTaxRateBps: scenario.withdrawalTaxRateBps,
      capitalAtRetirementCents: simulation.capitalAtRetirementCents,
      finalCapitalCents: simulation.finalCapitalCents,
      totalEstimatedTaxCents: simulation.totalEstimatedTaxCents,
      isSustainable,
      depletionAge: simulation.depletionAge,
      bridgeYearsCount: simulation.bridgeYearsCount,
      peakSwrBridgeBps: simulation.peakSwrBridgeBps,
      peakSwrPostPensionBps: simulation.peakSwrPostPensionBps,
      diagnostic,
      annualSeries: simulation.annualSeries,
      stressTest: null,
    };
  }

  static evaluate(
    params: EvaluateRetirementScenariosParams,
  ): EvaluateRetirementResponseDto {
    const projectionA = RetirementProjectionCalculator.projectScenario({
      scenario: params.scenarioA,
      snapshot: params.snapshot,
    });

    const projectionB =
      params.scenarioB !== undefined && params.scenarioB !== null
        ? RetirementProjectionCalculator.projectScenario({
            scenario: params.scenarioB,
            snapshot: params.snapshot,
          })
        : null;

    const comparisonDelta =
      projectionB !== null
        ? computeComparisonDelta(projectionA, projectionB)
        : null;

    return {
      asOfMonth: params.asOfMonth.toString(),
      projectionA,
      projectionB,
      comparisonDelta,
    };
  }
}
