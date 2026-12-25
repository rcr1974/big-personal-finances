import type { Account } from "@/domain/entities/Account";
import {
  DEFAULT_BUCKET_TARGETS,
  PATRIMONIAL_BUCKET_ORDER,
  type BucketTarget,
} from "@/domain/entities/BucketTarget";
import type { Valuation } from "@/domain/entities/Valuation";
import type { Vehicle } from "@/domain/entities/Vehicle";
import { PortfolioCalculator } from "@/domain/services/PortfolioCalculator";
import { Money } from "@/domain/value-objects/Money";
import type { YearMonth } from "@/domain/value-objects/YearMonth";
import type {
  BucketAssetItemDto,
  BucketRowDto,
} from "@/shared/contracts/buckets.contract";
import type {
  BucketRebalanceStatus,
  PatrimonialBucket,
} from "@/shared/contracts/enums.contract";
import {
  BPS_SCALE_BIGINT,
  BUCKET_META,
  computeShareBps,
  computeWeightedKidStats,
  normalizeZero,
  roundHalfAwayFromZero,
  sortAssets,
  type AccountMonthSnapshot,
} from "./buckets-math";

interface ActiveRawAsset {
  readonly assetKind: "account" | "vehicle";
  readonly id: string;
  readonly name: string;
  readonly institution: string;
  readonly assetType: Account["type"] | Vehicle["type"];
  readonly bucketKey: PatrimonialBucket | null;
  readonly kidRiskLevel: number | null;
  readonly valueCents: number;
  readonly isEstimated: boolean;
}

export interface CollectedActiveAssets {
  readonly allAssignableAssets: BucketAssetItemDto[];
  readonly activeAccountsCount: number;
  readonly activeVehiclesCount: number;
  readonly totalPositiveAssetsCents: number;
}

export interface PartitionedPositiveAssets {
  readonly positiveAssets: BucketAssetItemDto[];
  readonly positiveByBucket: Map<PatrimonialBucket, BucketAssetItemDto[]>;
  readonly unassignedAssets: BucketAssetItemDto[];
  readonly missingKidAssetsCount: number;
}

export interface BuiltBucketRowsResult {
  readonly buckets: BucketRowDto[];
  readonly hasCustomTargets: boolean;
  readonly rebalanceRequiredCount: number;
  readonly maxAbsDeviationBucketKey: PatrimonialBucket | null;
  readonly maxAbsDeviationBps: number | null;
}

export function collectActiveAssets(params: {
  readonly accounts: readonly Account[];
  readonly vehicles: readonly Vehicle[];
  readonly valuationsByVehicle: ReadonlyMap<string, readonly Valuation[]>;
  readonly accountCascades: ReadonlyMap<
    string,
    ReadonlyMap<string, AccountMonthSnapshot>
  >;
  readonly asOfMonth: YearMonth;
}): CollectedActiveAssets {
  const {
    accounts,
    vehicles,
    valuationsByVehicle,
    accountCascades,
    asOfMonth,
  } = params;
  const asOfMonthStr = asOfMonth.toString();
  const activeRawAssets: ActiveRawAsset[] = [];

  let activeAccountsCount = 0;
  let activeVehiclesCount = 0;
  let totalPositiveAssets = Money.zero();

  for (const account of accounts) {
    if (account.archivedAt !== null) {
      continue;
    }
    activeAccountsCount += 1;

    const snapshot = accountCascades.get(account.id)?.get(asOfMonthStr);
    const closingBalanceCents = snapshot?.closingBalanceCents ?? 0;
    const isEstimated = snapshot !== undefined ? !snapshot.isClosed : false;

    if (closingBalanceCents > 0) {
      totalPositiveAssets = totalPositiveAssets.add(
        Money.fromCents(closingBalanceCents),
      );
    }

    activeRawAssets.push({
      assetKind: "account",
      id: account.id,
      name: account.name,
      institution: account.institution,
      assetType: account.type,
      bucketKey: account.bucketKey,
      kidRiskLevel: account.kidRiskLevel,
      valueCents: closingBalanceCents,
      isEstimated,
    });
  }

  for (const vehicle of vehicles) {
    if (vehicle.archivedAt !== null) {
      continue;
    }
    activeVehiclesCount += 1;

    const resolved = PortfolioCalculator.resolveVehicleValueAtMonth(
      vehicle,
      valuationsByVehicle.get(vehicle.id) ?? [],
      asOfMonth,
    );

    if (resolved.valueCents > 0) {
      totalPositiveAssets = totalPositiveAssets.add(
        Money.fromCents(resolved.valueCents),
      );
    }

    activeRawAssets.push({
      assetKind: "vehicle",
      id: vehicle.id,
      name: vehicle.name,
      institution: vehicle.institution,
      assetType: vehicle.type,
      bucketKey: vehicle.bucketKey,
      kidRiskLevel: vehicle.kidRiskLevel,
      valueCents: resolved.valueCents,
      isEstimated: resolved.isEstimated,
    });
  }

  const totalPositiveAssetsCents = totalPositiveAssets.cents;
  const allAssignableAssets = sortAssets(
    activeRawAssets.map((item) => ({
      ...item,
      shareBps: computeShareBps(item.valueCents, totalPositiveAssetsCents),
    })),
  );

  return {
    allAssignableAssets,
    activeAccountsCount,
    activeVehiclesCount,
    totalPositiveAssetsCents,
  };
}

export function partitionPositiveAssets(
  allAssignableAssets: readonly BucketAssetItemDto[],
): PartitionedPositiveAssets {
  const positiveAssets = allAssignableAssets.filter(
    (item) => item.valueCents > 0,
  );
  const positiveByBucket = new Map<PatrimonialBucket, BucketAssetItemDto[]>(
    PATRIMONIAL_BUCKET_ORDER.map((key) => [key, []]),
  );
  const unassignedAssets: BucketAssetItemDto[] = [];
  let missingKidAssetsCount = 0;

  for (const asset of positiveAssets) {
    if (asset.kidRiskLevel === null) {
      missingKidAssetsCount += 1;
    }
    if (asset.bucketKey === null) {
      unassignedAssets.push(asset);
    } else {
      positiveByBucket.get(asset.bucketKey)?.push(asset);
    }
  }

  return {
    positiveAssets,
    positiveByBucket,
    unassignedAssets,
    missingKidAssetsCount,
  };
}

export function buildBucketRows(params: {
  readonly bucketTargets: readonly BucketTarget[];
  readonly positiveByBucket: ReadonlyMap<
    PatrimonialBucket,
    BucketAssetItemDto[]
  >;
  readonly totalPositiveAssetsCents: number;
}): BuiltBucketRowsResult {
  const { bucketTargets, positiveByBucket, totalPositiveAssetsCents } = params;
  const hasData = totalPositiveAssetsCents > 0;
  const customTargetMap = new Map<PatrimonialBucket, BucketTarget>(
    bucketTargets.map((target) => [target.bucketKey, target]),
  );
  const hasCustomTargets = customTargetMap.size > 0;

  let rebalanceRequiredCount = 0;
  let maxAbsDeviationBucketKey: PatrimonialBucket | null = null;
  let maxAbsDeviationBps: number | null = null;

  const buckets: BucketRowDto[] = PATRIMONIAL_BUCKET_ORDER.map((bucketKey) => {
    const meta = BUCKET_META[bucketKey];
    const customTarget = customTargetMap.get(bucketKey);
    const defaultTarget = DEFAULT_BUCKET_TARGETS[bucketKey];
    const targetBps = customTarget?.targetBps ?? defaultTarget.targetBps;
    const toleranceBps =
      customTarget?.toleranceBps ?? defaultTarget.toleranceBps;

    const assets = positiveByBucket.get(bucketKey) ?? [];
    let actualValue = Money.zero();
    for (const asset of assets) {
      actualValue = actualValue.add(Money.fromCents(asset.valueCents));
    }
    const actualValueCents = actualValue.cents;

    const actualBps = computeShareBps(
      actualValueCents,
      totalPositiveAssetsCents,
    );
    const deviationBps = normalizeZero(actualBps - targetBps);
    const targetValueCents =
      totalPositiveAssetsCents > 0
        ? normalizeZero(
            Number(
              roundHalfAwayFromZero(
                BigInt(totalPositiveAssetsCents) * BigInt(targetBps),
                BPS_SCALE_BIGINT,
              ),
            ),
          )
        : 0;
    const suggestedAdjustmentCents = normalizeZero(
      targetValueCents - actualValueCents,
    );

    const status: BucketRebalanceStatus =
      hasData && Math.abs(deviationBps) > toleranceBps
        ? "rebalance_required"
        : "on_target";

    if (status === "rebalance_required") {
      rebalanceRequiredCount += 1;
    }

    if (
      hasData &&
      (maxAbsDeviationBps === null ||
        Math.abs(deviationBps) > Math.abs(maxAbsDeviationBps))
    ) {
      maxAbsDeviationBucketKey = bucketKey;
      maxAbsDeviationBps = deviationBps;
    }

    const kidStats = computeWeightedKidStats(assets, actualValueCents);

    return {
      bucketKey,
      order: meta.order,
      label: meta.label,
      shortLabel: meta.shortLabel,
      description: meta.description,
      actualValueCents,
      actualBps,
      targetBps,
      toleranceBps,
      deviationBps,
      targetValueCents,
      suggestedAdjustmentCents,
      status,
      weightedKidHundredths: kidStats.weightedKidHundredths,
      kidCoverageBps: kidStats.kidCoverageBps,
      assetsCount: assets.length,
      assets,
    };
  });

  return {
    buckets,
    hasCustomTargets,
    rebalanceRequiredCount,
    maxAbsDeviationBucketKey,
    maxAbsDeviationBps,
  };
}

export function computeUnassignedSummary(
  unassignedAssets: readonly BucketAssetItemDto[],
  totalPositiveAssetsCents: number,
): {
  readonly valueCents: number;
  readonly shareBps: number;
} {
  let unassignedValue = Money.zero();
  for (const asset of unassignedAssets) {
    unassignedValue = unassignedValue.add(Money.fromCents(asset.valueCents));
  }
  const valueCents = unassignedValue.cents;
  return {
    valueCents,
    shareBps: computeShareBps(valueCents, totalPositiveAssetsCents),
  };
}
