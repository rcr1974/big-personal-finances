import type {
  RetirementBridgeLiquidityStatus,
  RetirementSolvencyStatus,
  RetirementStressStatus,
  RetirementSwrStatus,
} from "@/shared/contracts/enums.contract";
import type {
  RetirementComparisonDeltaDto,
  RetirementCorrectionLeversDto,
  RetirementDiagnosticDto,
  RetirementScenarioProjectionDto,
} from "@/shared/contracts/retirement.contract";
import { normalizeZero } from "@/shared/formatters";
import {
  MONTHS_PER_YEAR,
  computeCoverageTenths,
  roundHalfAwayFromZero,
} from "./retirement-math";

const SURPLUS_RESERVE_MONTHS = 12;
const BRIDGE_STRONG_TENTHS = 240;
const BRIDGE_MODERATE_TENTHS = 120;
const SWR_COMFORTABLE_MAX_BPS = 400;
const SWR_ELEVATED_MAX_BPS = 550;
const STRESS_ROBUST_MIN_BPS = 8000;
const STRESS_MODERATE_MIN_BPS = 6000;

export interface BuildRetirementDiagnosticParams {
  readonly horizonAge: number;
  readonly monthlyRetirementExpenseCents: number;
  readonly finalCapitalCents: number;
  readonly depletionAge: number | null;
  readonly levers: RetirementCorrectionLeversDto | null;
  readonly bridgeYearsCount: number;
  readonly safetyBucketCents: number;
  readonly totalBridgeNetDeficitCents: bigint;
  readonly peakSwrBridgeBps: number | null;
  readonly peakSwrPostPensionBps: number | null;
  readonly survivalProbabilityBps: number | null;
}

export function resolveStressStatus(
  survivalProbabilityBps: number | null,
): RetirementStressStatus | null {
  if (survivalProbabilityBps === null) {
    return null;
  }
  if (survivalProbabilityBps >= STRESS_ROBUST_MIN_BPS) {
    return "robust";
  }
  if (survivalProbabilityBps >= STRESS_MODERATE_MIN_BPS) {
    return "moderate";
  }
  return "fragile";
}

function resolveSolvencyStatus(params: {
  readonly isSustainable: boolean;
  readonly finalCapitalCents: number;
  readonly monthlyRetirementExpenseCents: number;
}): RetirementSolvencyStatus {
  if (!params.isSustainable) {
    return "depleted";
  }
  const reserveThreshold =
    params.monthlyRetirementExpenseCents * SURPLUS_RESERVE_MONTHS;
  return params.finalCapitalCents >= reserveThreshold ? "surplus" : "tight";
}

function resolveSwrStatus(params: {
  readonly peakSwrBridgeBps: number | null;
  readonly peakSwrPostPensionBps: number | null;
  readonly isSustainable: boolean;
}): RetirementSwrStatus {
  const candidates = [
    params.peakSwrBridgeBps,
    params.peakSwrPostPensionBps,
  ].filter((value): value is number => value !== null);

  if (candidates.length === 0) {
    return params.isSustainable ? "comfortable" : "high";
  }
  const maxPeak = Math.max(...candidates);
  if (maxPeak <= SWR_COMFORTABLE_MAX_BPS) {
    return "comfortable";
  }
  if (maxPeak <= SWR_ELEVATED_MAX_BPS) {
    return "elevated";
  }
  return "high";
}

function buildBridgeLiquidityDiagnostic(params: {
  readonly bridgeYearsCount: number;
  readonly safetyBucketCents: number;
  readonly totalBridgeNetDeficitCents: bigint;
}): RetirementDiagnosticDto["bridgeLiquidity"] {
  const { bridgeYearsCount, safetyBucketCents, totalBridgeNetDeficitCents } =
    params;

  if (bridgeYearsCount === 0) {
    return {
      status: "not_applicable",
      bridgeYearsCount: 0,
      safetyBucketCents,
      averageBridgeMonthlyDeficitCents: 0,
      coveredMonthsTenths: null,
      coversFullBridgePhase: false,
    };
  }

  const bridgeMonthsCount = bridgeYearsCount * MONTHS_PER_YEAR;
  const averageBridgeMonthlyDeficitCents = normalizeZero(
    Number(
      roundHalfAwayFromZero(
        totalBridgeNetDeficitCents,
        BigInt(bridgeMonthsCount),
      ),
    ),
  );

  if (averageBridgeMonthlyDeficitCents === 0) {
    return {
      status: "strong",
      bridgeYearsCount,
      safetyBucketCents,
      averageBridgeMonthlyDeficitCents: 0,
      coveredMonthsTenths: null,
      coversFullBridgePhase: true,
    };
  }

  const coveredMonthsTenths = computeCoverageTenths(
    safetyBucketCents,
    averageBridgeMonthlyDeficitCents,
  );
  const effectiveTenths = coveredMonthsTenths ?? 0;
  const coversFullBridgePhase = effectiveTenths >= bridgeMonthsCount * 10;

  let status: RetirementBridgeLiquidityStatus;
  if (coversFullBridgePhase || effectiveTenths >= BRIDGE_STRONG_TENTHS) {
    status = "strong";
  } else if (effectiveTenths >= BRIDGE_MODERATE_TENTHS) {
    status = "moderate";
  } else {
    status = "insufficient";
  }

  return {
    status,
    bridgeYearsCount,
    safetyBucketCents,
    averageBridgeMonthlyDeficitCents,
    coveredMonthsTenths,
    coversFullBridgePhase,
  };
}

export function buildRetirementDiagnostic(
  params: BuildRetirementDiagnosticParams,
): RetirementDiagnosticDto {
  const isSustainable = params.depletionAge === null;
  const yearsShortOfHorizon =
    params.depletionAge === null
      ? 0
      : Math.max(0, params.horizonAge - params.depletionAge);

  return {
    solvency: {
      status: resolveSolvencyStatus({
        isSustainable,
        finalCapitalCents: params.finalCapitalCents,
        monthlyRetirementExpenseCents: params.monthlyRetirementExpenseCents,
      }),
      horizonAge: params.horizonAge,
      finalCapitalCents: params.finalCapitalCents,
      depletionAge: params.depletionAge,
      yearsShortOfHorizon,
      levers: params.levers,
    },
    bridgeLiquidity: buildBridgeLiquidityDiagnostic({
      bridgeYearsCount: params.bridgeYearsCount,
      safetyBucketCents: params.safetyBucketCents,
      totalBridgeNetDeficitCents: params.totalBridgeNetDeficitCents,
    }),
    withdrawalAndStress: {
      peakSwrBridgeBps: params.peakSwrBridgeBps,
      peakSwrPostPensionBps: params.peakSwrPostPensionBps,
      swrStatus: resolveSwrStatus({
        peakSwrBridgeBps: params.peakSwrBridgeBps,
        peakSwrPostPensionBps: params.peakSwrPostPensionBps,
        isSustainable,
      }),
      survivalProbabilityBps: params.survivalProbabilityBps,
      stressStatus: resolveStressStatus(params.survivalProbabilityBps),
    },
  };
}

export function computeComparisonDelta(
  projectionA: RetirementScenarioProjectionDto,
  projectionB: RetirementScenarioProjectionDto,
): RetirementComparisonDeltaDto {
  const peakSwrBridgeDeltaBps =
    projectionA.peakSwrBridgeBps !== null &&
    projectionB.peakSwrBridgeBps !== null
      ? normalizeZero(
          projectionA.peakSwrBridgeBps - projectionB.peakSwrBridgeBps,
        )
      : null;

  const peakSwrPostPensionDeltaBps =
    projectionA.peakSwrPostPensionBps !== null &&
    projectionB.peakSwrPostPensionBps !== null
      ? normalizeZero(
          projectionA.peakSwrPostPensionBps - projectionB.peakSwrPostPensionBps,
        )
      : null;

  return {
    capitalAtRetirementDeltaCents: normalizeZero(
      projectionA.capitalAtRetirementCents -
        projectionB.capitalAtRetirementCents,
    ),
    finalCapitalDeltaCents: normalizeZero(
      projectionA.finalCapitalCents - projectionB.finalCapitalCents,
    ),
    totalEstimatedTaxDeltaCents: normalizeZero(
      projectionA.totalEstimatedTaxCents - projectionB.totalEstimatedTaxCents,
    ),
    peakSwrBridgeDeltaBps,
    peakSwrPostPensionDeltaBps,
  };
}
