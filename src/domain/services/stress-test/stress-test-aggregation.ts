import { PATRIMONIAL_BUCKET_ORDER } from "@/domain/entities/BucketTarget";
import type {
  PatrimonialBucket,
  StressTestDegradationReason,
  StressTestEstimationMode,
  StressTestProxyKey,
  StressTestResolvedSource,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import type {
  StressTestAssumptionDto,
  StressTestBucketImpactDto,
  StressTestSourceBreakdownDto,
  StressTestVehicleDiagnosticsDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import {
  applyShockCents,
  computeDrawdownBps,
  computeLossContributionBps,
  computeWeightBps,
  normalizeZero,
} from "./stress-test-math";

export const HIGH_RISK_CONSERVATIVE_SHOCK_THRESHOLD_BPS = -1000;
export const HIGH_RISK_LOSS_CONCENTRATION_BPS = 2500;

export interface AnalyzedAccountPosition {
  readonly accountId: string;
  readonly bucketKey: PatrimonialBucket | null;
  readonly currentValueCents: number;
}

export interface AnalyzedVehicleContext {
  readonly vehicleId: string;
  readonly vehicleName: string;
  readonly vehicleType: VehicleType;
  readonly institution: string;
  readonly bucketKey: PatrimonialBucket | null;
  readonly kidRiskLevel: number | null;
  readonly currentValueCents: number;
  readonly assumptionMode: StressTestEstimationMode;
  readonly effectiveProxyKey: StressTestProxyKey;
  readonly assumption: StressTestAssumptionDto | null;
  readonly diagnostics: StressTestVehicleDiagnosticsDto;
}

export interface EvaluatedVehicleShockInput {
  readonly context: AnalyzedVehicleContext;
  readonly resolvedSource: StressTestResolvedSource;
  readonly degradationReason: StressTestDegradationReason | null;
  readonly effectiveSensitivityBps: number | null;
  readonly estimatedShockBps: number;
}

export interface AggregatedScenarioResult {
  readonly analyzedPortfolioCents: number;
  readonly estimatedImpactCents: number;
  readonly estimatedDrawdownBps: number;
  readonly postStressPortfolioCents: number;
  readonly cashAccountsTotalCents: number;
  readonly topTwoLossShareBps: number;
  readonly sourceBreakdown: StressTestSourceBreakdownDto;
  readonly buckets: StressTestBucketImpactDto[];
  readonly vehicles: StressTestVehicleImpactDto[];
}

function isConservativeBucket(bucketKey: PatrimonialBucket | null): boolean {
  return bucketKey === "safety_liquidity" || bucketKey === "defensive_income";
}

function compareVehicleImpacts(
  a: StressTestVehicleImpactDto,
  b: StressTestVehicleImpactDto,
): number {
  if (a.estimatedImpactCents !== b.estimatedImpactCents) {
    return a.estimatedImpactCents - b.estimatedImpactCents;
  }
  if (a.currentValueCents !== b.currentValueCents) {
    return b.currentValueCents - a.currentValueCents;
  }
  const nameCmp = a.vehicleName.localeCompare(b.vehicleName, "es-ES");
  if (nameCmp !== 0) {
    return nameCmp;
  }
  return a.vehicleId.localeCompare(b.vehicleId);
}

export function buildSourceBreakdown(
  vehicles: readonly StressTestVehicleImpactDto[],
): StressTestSourceBreakdownDto {
  let realDataCount = 0;
  let categoryProxyCount = 0;
  let manualOverrideCount = 0;
  let realDataValueCents = 0;
  let categoryProxyValueCents = 0;
  let manualOverrideValueCents = 0;

  for (const vehicle of vehicles) {
    if (vehicle.resolvedSource === "real_data") {
      realDataCount += 1;
      realDataValueCents += vehicle.currentValueCents;
    } else if (vehicle.resolvedSource === "category_proxy") {
      categoryProxyCount += 1;
      categoryProxyValueCents += vehicle.currentValueCents;
    } else {
      manualOverrideCount += 1;
      manualOverrideValueCents += vehicle.currentValueCents;
    }
  }

  return {
    realDataCount,
    categoryProxyCount,
    manualOverrideCount,
    realDataValueCents,
    categoryProxyValueCents,
    manualOverrideValueCents,
  };
}

interface BucketAccumulator {
  currentValueCents: number;
  estimatedImpactCents: number;
  vehiclesCount: number;
  accountsCount: number;
}

function emptyBucketAccumulator(): BucketAccumulator {
  return {
    currentValueCents: 0,
    estimatedImpactCents: 0,
    vehiclesCount: 0,
    accountsCount: 0,
  };
}

export function buildBucketImpacts(params: {
  readonly vehicles: readonly StressTestVehicleImpactDto[];
  readonly positiveAccounts: readonly AnalyzedAccountPosition[];
  readonly analyzedPortfolioCents: number;
}): StressTestBucketImpactDto[] {
  const { vehicles, positiveAccounts, analyzedPortfolioCents } = params;
  const accumulators = new Map<PatrimonialBucket | null, BucketAccumulator>(
    PATRIMONIAL_BUCKET_ORDER.map((key) => [key, emptyBucketAccumulator()]),
  );

  const getOrCreate = (key: PatrimonialBucket | null): BucketAccumulator => {
    let acc = accumulators.get(key);
    if (acc === undefined) {
      acc = emptyBucketAccumulator();
      accumulators.set(key, acc);
    }
    return acc;
  };

  for (const account of positiveAccounts) {
    const acc = getOrCreate(account.bucketKey);
    acc.currentValueCents += account.currentValueCents;
    acc.accountsCount += 1;
  }

  for (const vehicle of vehicles) {
    const acc = getOrCreate(vehicle.bucketKey);
    acc.currentValueCents += vehicle.currentValueCents;
    acc.estimatedImpactCents += vehicle.estimatedImpactCents;
    acc.vehiclesCount += 1;
  }

  const orderedKeys: Array<PatrimonialBucket | null> = [
    ...PATRIMONIAL_BUCKET_ORDER,
  ];
  const unassigned = accumulators.get(null);
  if (
    unassigned !== undefined &&
    (unassigned.vehiclesCount > 0 || unassigned.accountsCount > 0)
  ) {
    orderedKeys.push(null);
  }

  let totalNegativeBucketLossAbsCents = 0;
  for (const key of orderedKeys) {
    const acc = accumulators.get(key);
    if (acc !== undefined && acc.estimatedImpactCents < 0) {
      totalNegativeBucketLossAbsCents += -acc.estimatedImpactCents;
    }
  }

  return orderedKeys.map((bucketKey) => {
    const acc = accumulators.get(bucketKey) ?? emptyBucketAccumulator();
    const postStressValueCents = Math.max(
      0,
      acc.currentValueCents + acc.estimatedImpactCents,
    );
    return {
      bucketKey,
      currentValueCents: acc.currentValueCents,
      portfolioWeightBps: computeWeightBps(
        acc.currentValueCents,
        analyzedPortfolioCents,
      ),
      estimatedShockBps: computeDrawdownBps(
        acc.estimatedImpactCents,
        acc.currentValueCents,
      ),
      estimatedImpactCents: normalizeZero(acc.estimatedImpactCents),
      postStressValueCents: normalizeZero(postStressValueCents),
      lossContributionBps: computeLossContributionBps(
        acc.estimatedImpactCents,
        totalNegativeBucketLossAbsCents,
      ),
      vehiclesCount: acc.vehiclesCount,
      accountsCount: acc.accountsCount,
    };
  });
}

interface AppliedVehicleShock {
  readonly entry: EvaluatedVehicleShockInput;
  readonly estimatedImpactCents: number;
  readonly postStressValueCents: number;
}

function buildVehicleImpactDto(
  applied: AppliedVehicleShock,
  analyzedPortfolioCents: number,
  totalNegativeVehicleLossAbsCents: number,
): StressTestVehicleImpactDto {
  const { entry, estimatedImpactCents, postStressValueCents } = applied;
  const { context } = entry;
  const lossContributionBps = computeLossContributionBps(
    estimatedImpactCents,
    totalNegativeVehicleLossAbsCents,
  );
  const isHighRiskContributor =
    (isConservativeBucket(context.bucketKey) &&
      entry.estimatedShockBps < HIGH_RISK_CONSERVATIVE_SHOCK_THRESHOLD_BPS) ||
    lossContributionBps >= HIGH_RISK_LOSS_CONCENTRATION_BPS;

  return {
    vehicleId: context.vehicleId,
    vehicleName: context.vehicleName,
    vehicleType: context.vehicleType,
    institution: context.institution,
    bucketKey: context.bucketKey,
    kidRiskLevel: context.kidRiskLevel,
    currentValueCents: context.currentValueCents,
    portfolioWeightBps: computeWeightBps(
      context.currentValueCents,
      analyzedPortfolioCents,
    ),
    assumptionMode: context.assumptionMode,
    effectiveProxyKey: context.effectiveProxyKey,
    resolvedSource: entry.resolvedSource,
    degradationReason: entry.degradationReason,
    effectiveSensitivityBps: entry.effectiveSensitivityBps,
    estimatedShockBps: normalizeZero(entry.estimatedShockBps),
    estimatedImpactCents,
    postStressValueCents,
    lossContributionBps,
    isHighRiskContributor,
    diagnostics: context.diagnostics,
    assumption: context.assumption,
  };
}

function computeTopTwoLossShareBps(
  sortedVehicles: readonly StressTestVehicleImpactDto[],
  totalNegativeVehicleLossAbsCents: number,
): number {
  let topTwoNegativeImpactCents = 0;
  let negativeTaken = 0;
  for (const vehicle of sortedVehicles) {
    if (vehicle.estimatedImpactCents < 0 && negativeTaken < 2) {
      topTwoNegativeImpactCents += vehicle.estimatedImpactCents;
      negativeTaken += 1;
    }
  }
  return computeLossContributionBps(
    topTwoNegativeImpactCents,
    totalNegativeVehicleLossAbsCents,
  );
}

export function aggregateScenarioImpacts(params: {
  readonly evaluatedVehicles: readonly EvaluatedVehicleShockInput[];
  readonly positiveAccounts: readonly AnalyzedAccountPosition[];
}): AggregatedScenarioResult {
  const { evaluatedVehicles, positiveAccounts } = params;

  const cashAccountsTotalCents = positiveAccounts.reduce(
    (sum, account) => sum + account.currentValueCents,
    0,
  );

  let vehiclesTotalCents = 0;
  let totalImpactCents = 0;
  let totalNegativeVehicleLossAbsCents = 0;

  const appliedList: AppliedVehicleShock[] = evaluatedVehicles.map((entry) => {
    const { estimatedImpactCents, postStressValueCents } = applyShockCents(
      entry.context.currentValueCents,
      entry.estimatedShockBps,
    );
    vehiclesTotalCents += entry.context.currentValueCents;
    totalImpactCents += estimatedImpactCents;
    if (estimatedImpactCents < 0) {
      totalNegativeVehicleLossAbsCents += -estimatedImpactCents;
    }
    return { entry, estimatedImpactCents, postStressValueCents };
  });

  const analyzedPortfolioCents = cashAccountsTotalCents + vehiclesTotalCents;
  const vehicles = appliedList
    .map((applied) =>
      buildVehicleImpactDto(
        applied,
        analyzedPortfolioCents,
        totalNegativeVehicleLossAbsCents,
      ),
    )
    .sort(compareVehicleImpacts);

  return {
    analyzedPortfolioCents,
    estimatedImpactCents: normalizeZero(totalImpactCents),
    estimatedDrawdownBps: computeDrawdownBps(
      totalImpactCents,
      analyzedPortfolioCents,
    ),
    postStressPortfolioCents: normalizeZero(
      Math.max(0, analyzedPortfolioCents + totalImpactCents),
    ),
    cashAccountsTotalCents,
    topTwoLossShareBps: computeTopTwoLossShareBps(
      vehicles,
      totalNegativeVehicleLossAbsCents,
    ),
    sourceBreakdown: buildSourceBreakdown(vehicles),
    buckets: buildBucketImpacts({
      vehicles,
      positiveAccounts,
      analyzedPortfolioCents,
    }),
    vehicles,
  };
}
