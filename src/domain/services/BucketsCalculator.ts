import type { Account } from "@/domain/entities/Account";
import type { BucketTarget } from "@/domain/entities/BucketTarget";
import type { CapitalTransaction } from "@/domain/entities/CapitalTransaction";
import type { MonthlyFlow } from "@/domain/entities/MonthlyFlow";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type { BucketsOverviewResponseDto } from "@/shared/contracts/buckets.contract";
import {
  buildBucketRows,
  collectActiveAssets,
  computeUnassignedSummary,
  partitionPositiveAssets,
} from "./buckets/buckets-allocation";
import { calculateAnnualPerformance } from "./buckets/buckets-annual-performance";
import {
  buildAccountCascades,
  computeWeightedKidStats,
  groupValuationsByVehicle,
} from "./buckets/buckets-math";

export interface CalculateBucketsOverviewInput {
  readonly accounts: readonly Account[];
  readonly flows: readonly MonthlyFlow[];
  readonly vehicles: readonly Vehicle[];
  readonly valuations: readonly Valuation[];
  readonly transactions: readonly CapitalTransaction[];
  readonly bucketTargets: readonly BucketTarget[];
  readonly asOfMonth: YearMonth;
}

export class BucketsCalculator {
  static calculateOverview(
    input: CalculateBucketsOverviewInput,
  ): BucketsOverviewResponseDto {
    const {
      accounts,
      flows,
      vehicles,
      valuations,
      transactions,
      bucketTargets,
      asOfMonth,
    } = input;

    const valuationsByVehicle = groupValuationsByVehicle(valuations);
    const accountCascades = buildAccountCascades(
      accounts,
      flows,
      transactions,
      asOfMonth,
    );

    const {
      allAssignableAssets,
      activeAccountsCount,
      activeVehiclesCount,
      totalPositiveAssetsCents,
    } = collectActiveAssets({
      accounts,
      vehicles,
      valuationsByVehicle,
      accountCascades,
      asOfMonth,
    });

    const {
      positiveAssets,
      positiveByBucket,
      unassignedAssets,
      missingKidAssetsCount,
    } = partitionPositiveAssets(allAssignableAssets);

    const {
      buckets,
      hasCustomTargets,
      rebalanceRequiredCount,
      maxAbsDeviationBucketKey,
      maxAbsDeviationBps,
    } = buildBucketRows({
      bucketTargets,
      positiveByBucket,
      totalPositiveAssetsCents,
    });

    const unassignedSummary = computeUnassignedSummary(
      unassignedAssets,
      totalPositiveAssetsCents,
    );
    const globalKidStats = computeWeightedKidStats(
      positiveAssets,
      totalPositiveAssetsCents,
    );

    const annualPerformance = calculateAnnualPerformance({
      accounts,
      vehicles,
      valuationsByVehicle,
      transactions,
      accountCascades,
      asOfMonth,
    });

    const ytdRow = annualPerformance[0];

    return {
      asOfMonth: asOfMonth.toString(),
      hasData: totalPositiveAssetsCents > 0,
      hasCustomTargets,
      kpis: {
        totalPositiveAssetsCents,
        activeAccountsCount,
        activeVehiclesCount,
        rebalanceRequiredCount,
        maxAbsDeviationBucketKey,
        maxAbsDeviationBps,
        weightedKidHundredths: globalKidStats.weightedKidHundredths,
        kidCoverageBps: globalKidStats.kidCoverageBps,
        unassignedAssetsCount: unassignedAssets.length,
        unassignedValueCents: unassignedSummary.valueCents,
        missingKidAssetsCount,
        ytdYear: ytdRow?.year ?? asOfMonth.year,
        ytdReturnBps: ytdRow?.total.returnBps ?? null,
        ytdGainLossCents: ytdRow?.total.gainLossCents ?? 0,
      },
      buckets,
      unassigned: {
        valueCents: unassignedSummary.valueCents,
        shareBps: unassignedSummary.shareBps,
        assetsCount: unassignedAssets.length,
        assets: unassignedAssets,
      },
      allAssignableAssets,
      annualPerformance,
    };
  }
}
