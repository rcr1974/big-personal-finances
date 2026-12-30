import type { Account } from "@/domain/entities/Account";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { BucketsCalculator } from "@/domain/services/BucketsCalculator";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BucketAssetItemDto } from "@/shared/contracts/buckets.contract";
import {
  RETIREMENT_HORIZON_AGE_DEFAULT,
  RETIREMENT_INFLATION_DEFAULT_BPS,
  RETIREMENT_PENSION_START_AGE_DEFAULT,
  RETIREMENT_TAX_RATE_DEFAULT_BPS,
  type GetRetirementDefaultsResponseDto,
  type RetirementScenarioParamsDto,
} from "@/shared/contracts/retirement.contract";
import { normalizeZero } from "@/shared/formatters";
import { clampInt, roundHalfAwayFromZero } from "./retirement-math";
import {
  deriveRetirementPresets,
  type BucketExposureInput,
} from "./retirement-presets";

export const RETIREMENT_MAX_CLOSED_MONTHS = 12;
export const DEFAULT_SUGGESTED_CURRENT_AGE = 45;
export const DEFAULT_SUGGESTED_RETIREMENT_AGE = 60;
export const DEFAULT_SUGGESTED_RETIREMENT_EXPENSE_CENTS = 200_000;

export interface CalculateRetirementDefaultsInput {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
}

export interface RetirementPatrimonialSnapshot {
  readonly initialLiquidCapitalCents: number;
  readonly initialLiquidCostBasisCents: number;
  readonly safetyBucketCents: number;
  readonly illiquidAssetsCents: number;
  readonly initialIlliquidCostBasisCents: number;
  readonly totalCashAccountsCents: number;
  readonly pensionPlansInLiquidCents: number;
  readonly exposure: BucketExposureInput;
}

export interface ClosedMonthlyFlowsSummary {
  readonly closedMonthsSampleCount: number;
  readonly averageClosedMonthlyIncomeCents: number;
  readonly averageClosedMonthlyExpenseCents: number;
  readonly averageClosedMonthlySavingsCents: number;
  readonly suggestedMonthlyContributionCents: number;
}

interface ClosedMonthTotals {
  readonly ym: YearMonth;
  readonly incomeCents: bigint;
  readonly expenseCents: bigint;
}

interface MutableExposure {
  safetyLiquidityCents: number;
  defensiveIncomeCents: number;
  liquidGrowthCents: number;
  alternativesIlliquidCents: number;
  unassignedAccountsCents: number;
  unassignedVehiclesCents: number;
}

function groupValuationsByVehicle(
  valuations: readonly Valuation[],
): Map<string, Valuation[]> {
  const grouped = new Map<string, Valuation[]>();
  for (const valuation of valuations) {
    const existing = grouped.get(valuation.vehicleId);
    if (existing === undefined) {
      grouped.set(valuation.vehicleId, [valuation]);
    } else {
      existing.push(valuation);
    }
  }
  return grouped;
}

function recordBucketExposure(
  exposure: MutableExposure,
  asset: BucketAssetItemDto,
): void {
  if (asset.bucketKey === "safety_liquidity") {
    exposure.safetyLiquidityCents += asset.valueCents;
    return;
  }
  if (asset.bucketKey === "defensive_income") {
    exposure.defensiveIncomeCents += asset.valueCents;
    return;
  }
  if (asset.bucketKey === "liquid_growth") {
    exposure.liquidGrowthCents += asset.valueCents;
    return;
  }
  if (asset.bucketKey === "alternatives_illiquid") {
    exposure.alternativesIlliquidCents += asset.valueCents;
    return;
  }
  if (asset.assetKind === "account") {
    exposure.unassignedAccountsCents += asset.valueCents;
  } else {
    exposure.unassignedVehiclesCents += asset.valueCents;
  }
}

function resolveAssetCostBasisCents(params: {
  readonly asset: BucketAssetItemDto;
  readonly vehiclesById: ReadonlyMap<string, Vehicle>;
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly transactions: readonly CapitalTransaction[];
  readonly asOfMonth: YearMonth;
}): number {
  const { asset, vehiclesById, valuationsByVehicle, transactions, asOfMonth } =
    params;
  if (asset.assetKind === "account") {
    return asset.valueCents;
  }
  const vehicle = vehiclesById.get(asset.id);
  if (vehicle === undefined) {
    return asset.valueCents;
  }
  const position = PortfolioCalculator.calculateVehiclePosition({
    vehicle,
    valuations: valuationsByVehicle.get(vehicle.id) ?? [],
    transactions,
    asOfMonth,
    totalPortfolioValueCents: null,
  });
  return clampInt(position.netContributedCents, 0, asset.valueCents);
}

export function buildRetirementPatrimonialSnapshot(
  input: CalculateRetirementDefaultsInput,
): RetirementPatrimonialSnapshot {
  const { accounts, flows, vehicles, valuations, transactions, asOfMonth } =
    input;

  const overview = BucketsCalculator.calculateOverview({
    accounts,
    flows,
    vehicles,
    valuations,
    transactions,
    bucketTargets: [],
    asOfMonth,
  });

  const vehiclesById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const valuationsByVehicle = groupValuationsByVehicle(valuations);
  const exposure: MutableExposure = {
    safetyLiquidityCents: 0,
    defensiveIncomeCents: 0,
    liquidGrowthCents: 0,
    alternativesIlliquidCents: 0,
    unassignedAccountsCents: 0,
    unassignedVehiclesCents: 0,
  };

  let initialLiquidCapitalCents = 0;
  let initialLiquidCostBasisCents = 0;
  let illiquidAssetsCents = 0;
  let initialIlliquidCostBasisCents = 0;
  let totalCashAccountsCents = 0;
  let pensionPlansInLiquidCents = 0;

  for (const asset of overview.allAssignableAssets) {
    if (asset.valueCents <= 0) {
      continue;
    }

    recordBucketExposure(exposure, asset);

    if (asset.assetKind === "account") {
      totalCashAccountsCents += asset.valueCents;
    }

    const costBasisCents = resolveAssetCostBasisCents({
      asset,
      vehiclesById,
      valuationsByVehicle,
      transactions,
      asOfMonth,
    });

    if (asset.bucketKey === "alternatives_illiquid") {
      illiquidAssetsCents += asset.valueCents;
      initialIlliquidCostBasisCents += costBasisCents;
    } else {
      initialLiquidCapitalCents += asset.valueCents;
      initialLiquidCostBasisCents += costBasisCents;
      if (
        asset.assetKind === "vehicle" &&
        asset.assetType === "pension_plan"
      ) {
        pensionPlansInLiquidCents += asset.valueCents;
      }
    }
  }

  return {
    initialLiquidCapitalCents,
    initialLiquidCostBasisCents,
    safetyBucketCents: exposure.safetyLiquidityCents,
    illiquidAssetsCents,
    initialIlliquidCostBasisCents,
    totalCashAccountsCents,
    pensionPlansInLiquidCents,
    exposure,
  };
}

export function summarizeClosedMonthlyFlows(
  flows: readonly MonthlyFlow[],
  asOfMonth: YearMonth,
): ClosedMonthlyFlowsSummary {
  const flowsByMonth = new Map<string, MonthlyFlow[]>();
  for (const flow of flows) {
    const ym = YearMonth.parse(flow.yearMonth);
    if (ym.isAfter(asOfMonth)) {
      continue;
    }
    const existing = flowsByMonth.get(flow.yearMonth);
    if (existing === undefined) {
      flowsByMonth.set(flow.yearMonth, [flow]);
    } else {
      existing.push(flow);
    }
  }

  const closedMonths: ClosedMonthTotals[] = [];
  for (const [yearMonth, monthFlows] of flowsByMonth.entries()) {
    if (monthFlows.length === 0 || !monthFlows.every((flow) => flow.isClosed)) {
      continue;
    }
    let incomeCents = 0n;
    let expenseCents = 0n;
    for (const flow of monthFlows) {
      incomeCents += BigInt(flow.incomeCents);
      expenseCents += BigInt(flow.expenseCents);
    }
    closedMonths.push({
      ym: YearMonth.parse(yearMonth),
      incomeCents,
      expenseCents,
    });
  }

  closedMonths.sort((a, b) => b.ym.compareTo(a.ym));
  const sample = closedMonths.slice(0, RETIREMENT_MAX_CLOSED_MONTHS);
  const count = sample.length;

  if (count === 0) {
    return {
      closedMonthsSampleCount: 0,
      averageClosedMonthlyIncomeCents: 0,
      averageClosedMonthlyExpenseCents: 0,
      averageClosedMonthlySavingsCents: 0,
      suggestedMonthlyContributionCents: 0,
    };
  }

  let totalIncome = 0n;
  let totalExpense = 0n;
  for (const month of sample) {
    totalIncome += month.incomeCents;
    totalExpense += month.expenseCents;
  }

  const countBigInt = BigInt(count);
  const averageClosedMonthlyIncomeCents = normalizeZero(
    Number(roundHalfAwayFromZero(totalIncome, countBigInt)),
  );
  const averageClosedMonthlyExpenseCents = normalizeZero(
    Number(roundHalfAwayFromZero(totalExpense, countBigInt)),
  );
  const averageClosedMonthlySavingsCents = normalizeZero(
    averageClosedMonthlyIncomeCents - averageClosedMonthlyExpenseCents,
  );

  return {
    closedMonthsSampleCount: count,
    averageClosedMonthlyIncomeCents,
    averageClosedMonthlyExpenseCents,
    averageClosedMonthlySavingsCents,
    suggestedMonthlyContributionCents: Math.max(
      0,
      averageClosedMonthlySavingsCents,
    ),
  };
}

function buildSuggestedScenario(
  flowsSummary: ClosedMonthlyFlowsSummary,
): RetirementScenarioParamsDto {
  const suggestedExpenseCents =
    flowsSummary.averageClosedMonthlyExpenseCents > 0
      ? flowsSummary.averageClosedMonthlyExpenseCents
      : DEFAULT_SUGGESTED_RETIREMENT_EXPENSE_CENTS;

  return {
    name: "Plan base",
    isDefault: false,
    currentAge: DEFAULT_SUGGESTED_CURRENT_AGE,
    targetRetirementAge: DEFAULT_SUGGESTED_RETIREMENT_AGE,
    horizonAge: RETIREMENT_HORIZON_AGE_DEFAULT,
    initialLiquidCapitalCents: null,
    includeIlliquidAssets: false,
    monthlyContributionCents: flowsSummary.suggestedMonthlyContributionCents,
    monthlyRetirementExpenseCents: suggestedExpenseCents,
    publicPensionMonthlyNetCents: 0,
    publicPensionStartAge: RETIREMENT_PENSION_START_AGE_DEFAULT,
    marketProfile: "base",
    customRealReturnBps: null,
    withdrawalTaxRateBps: RETIREMENT_TAX_RATE_DEFAULT_BPS,
    referenceInflationBps: RETIREMENT_INFLATION_DEFAULT_BPS,
    events: [],
  };
}

export function calculateRetirementDefaults(
  input: CalculateRetirementDefaultsInput,
): GetRetirementDefaultsResponseDto {
  const snapshot = buildRetirementPatrimonialSnapshot(input);
  const flowsSummary = summarizeClosedMonthlyFlows(
    input.flows,
    input.asOfMonth,
  );
  const derivedPresets = deriveRetirementPresets(snapshot.exposure, false);

  return {
    asOfMonth: input.asOfMonth.toString(),
    initialLiquidCapitalCents: snapshot.initialLiquidCapitalCents,
    initialLiquidCostBasisCents: snapshot.initialLiquidCostBasisCents,
    safetyBucketCents: snapshot.safetyBucketCents,
    illiquidAssetsCents: snapshot.illiquidAssetsCents,
    initialIlliquidCostBasisCents: snapshot.initialIlliquidCostBasisCents,
    totalCashAccountsCents: snapshot.totalCashAccountsCents,
    pensionPlansInLiquidCents: snapshot.pensionPlansInLiquidCents,
    closedMonthsSampleCount: flowsSummary.closedMonthsSampleCount,
    averageClosedMonthlyIncomeCents:
      flowsSummary.averageClosedMonthlyIncomeCents,
    averageClosedMonthlyExpenseCents:
      flowsSummary.averageClosedMonthlyExpenseCents,
    averageClosedMonthlySavingsCents:
      flowsSummary.averageClosedMonthlySavingsCents,
    suggestedMonthlyContributionCents:
      flowsSummary.suggestedMonthlyContributionCents,
    annualVolatilityBps: derivedPresets.annualVolatilityBps,
    returnSource: derivedPresets.returnSource,
    presets: derivedPresets.presets,
    suggestedScenario: buildSuggestedScenario(flowsSummary),
  };
}
