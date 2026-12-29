import type { PatrimonialBucket } from "@/shared/contracts/enums.contract";
import type {
  StressTestBucketImpactDto,
  StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import { formatBpsToPercent, formatCentsToEur } from "@/shared/formatters";
import {
  BUCKET_ORDER_KEYS,
  getStressBucketFullLabel,
} from "@/ui/features/stress-test/stress-test.helpers";

export interface BucketImpactChartDatum {
  readonly key: string;
  readonly label: string;
  readonly absShockBps: number;
  readonly valueLabel: string;
  readonly isNegative: boolean;
  readonly bucket: StressTestBucketImpactDto;
}

export function buildBucketChartData(
  buckets: readonly StressTestBucketImpactDto[],
): BucketImpactChartDatum[] {
  const orderMap = new Map<PatrimonialBucket, number>(
    BUCKET_ORDER_KEYS.map((key, idx) => [key, idx]),
  );

  const ordered = [...buckets].sort((a, b) => {
    const aOrder = a.bucketKey === null ? 99 : (orderMap.get(a.bucketKey) ?? 98);
    const bOrder = b.bucketKey === null ? 99 : (orderMap.get(b.bucketKey) ?? 98);
    return aOrder - bOrder;
  });

  return ordered.map((bucket) => {
    const shockText = formatBpsToPercent(bucket.estimatedShockBps, {
      decimals: 1,
      showSign: bucket.estimatedShockBps > 0,
    });
    const impactText = formatCentsToEur(bucket.estimatedImpactCents, {
      showSign: bucket.estimatedImpactCents > 0,
    });
    return {
      key: bucket.bucketKey ?? "unassigned",
      label: getStressBucketFullLabel(bucket.bucketKey),
      absShockBps: Math.abs(bucket.estimatedShockBps),
      valueLabel: `${shockText} · ${impactText}`,
      isNegative: bucket.estimatedShockBps < 0,
      bucket,
    };
  });
}

export interface VehicleConcentrationChartDatum {
  readonly vehicleId: string;
  readonly vehicleName: string;
  readonly lossContributionBps: number;
  readonly valueLabel: string;
  readonly isWarningHighlight: boolean;
  readonly vehicle: StressTestVehicleImpactDto;
}

export function buildVehicleConcentrationData(
  vehicles: readonly StressTestVehicleImpactDto[],
  maxItems = 6,
): VehicleConcentrationChartDatum[] {
  const contributors = vehicles
    .filter((v) => v.lossContributionBps > 0)
    .sort((a, b) => a.estimatedImpactCents - b.estimatedImpactCents)
    .slice(0, maxItems);

  return contributors.map((vehicle) => {
    const shareText = formatBpsToPercent(vehicle.lossContributionBps, {
      decimals: 1,
    });
    const impactText = formatCentsToEur(vehicle.estimatedImpactCents);
    const isConservativeBucket =
      vehicle.bucketKey === "safety_liquidity" ||
      vehicle.bucketKey === "defensive_income";

    return {
      vehicleId: vehicle.vehicleId,
      vehicleName: vehicle.vehicleName,
      lossContributionBps: vehicle.lossContributionBps,
      valueLabel: `${shareText} · ${impactText}`,
      isWarningHighlight: vehicle.isHighRiskContributor && isConservativeBucket,
      vehicle,
    };
  });
}
