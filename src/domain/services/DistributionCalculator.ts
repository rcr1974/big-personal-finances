import { Money } from "@/domain/value-objects/Money";
import type { DistributionSliceDto } from "@/shared/contracts/dashboard.contract";
import type { VehicleType } from "@/shared/contracts/enums.contract";
import { VEHICLE_TYPE_LABELS } from "@/shared/formatters";

export type DistributionAssetTypeKey = "liquidity" | VehicleType;

export interface DistributionAccountInput {
  readonly institution: string;
  readonly closingBalanceCents: number;
}

export interface DistributionVehicleInput {
  readonly type: VehicleType;
  readonly institution: string;
  readonly currentValueCents: number;
}

export interface DistributionCalculationResult {
  readonly totalPositiveAssetsCents: number;
  readonly byAssetType: DistributionSliceDto[];
  readonly byInstitution: DistributionSliceDto[];
}

const ASSET_TYPE_LABELS: ReadonlyMap<string, string> = new Map([
  ["liquidity", "Liquidez"],
  ["fund", "Fondos de inversión"],
  ["fund_portfolio", "Carteras de fondos"],
  ["etf", "ETFs"],
  ["stock", "Acciones"],
  ["pension_plan", "Planes de pensiones"],
]);

function resolveAssetTypeSliceLabel(
  key: DistributionAssetTypeKey,
  vehicleTypeLabels?: ReadonlyMap<string, string>,
): string {
  if (key === "liquidity") {
    return "Liquidez";
  }

  const dynamicLabel = vehicleTypeLabels?.get(key);
  const pluralDefault = ASSET_TYPE_LABELS.get(key);
  const singularDefault = Object.hasOwn(VEHICLE_TYPE_LABELS, key)
    ? VEHICLE_TYPE_LABELS[key]
    : undefined;

  if (dynamicLabel !== undefined) {
    if (pluralDefault !== undefined && dynamicLabel === singularDefault) {
      return pluralDefault;
    }
    return dynamicLabel;
  }

  return pluralDefault ?? singularDefault ?? key;
}

function addToBucket<TKey extends string>(
  buckets: Map<TKey, Money>,
  key: TKey,
  amount: Money,
): void {
  const existing = buckets.get(key) ?? Money.zero();
  buckets.set(key, existing.add(amount));
}

function buildSortedSlices<TKey extends string>(
  buckets: ReadonlyMap<TKey, Money>,
  totalPositiveAssets: Money,
  resolveLabel: (key: TKey) => string,
): DistributionSliceDto[] {
  return Array.from(buckets.entries())
    .map(([key, amount]) => ({
      key,
      label: resolveLabel(key),
      amountCents: amount.cents,
      shareRatio: amount.ratioTo(totalPositiveAssets) ?? 0,
    }))
    .sort((a, b) => {
      if (a.amountCents !== b.amountCents) {
        return b.amountCents - a.amountCents;
      }
      const labelCmp = a.label.localeCompare(b.label, "es-ES");
      if (labelCmp !== 0) {
        return labelCmp;
      }
      return a.key.localeCompare(b.key, "es-ES");
    });
}

export class DistributionCalculator {
  static calculateDistribution(
    accountBalances: readonly DistributionAccountInput[],
    vehicleValues: readonly DistributionVehicleInput[],
    vehicleTypeLabels?: ReadonlyMap<string, string>,
  ): DistributionCalculationResult {
    const assetTypeBuckets = new Map<DistributionAssetTypeKey, Money>();
    const institutionBuckets = new Map<string, Money>();
    let totalPositiveAssets = Money.zero();

    for (const account of accountBalances) {
      const amount = Money.fromCents(account.closingBalanceCents);
      if (!amount.isPositive()) {
        continue;
      }

      totalPositiveAssets = totalPositiveAssets.add(amount);
      addToBucket(assetTypeBuckets, "liquidity", amount);

      const institution = account.institution.trim();
      if (institution.length > 0) {
        addToBucket(institutionBuckets, institution, amount);
      }
    }

    for (const vehicle of vehicleValues) {
      const amount = Money.fromCents(vehicle.currentValueCents);
      if (!amount.isPositive()) {
        continue;
      }

      totalPositiveAssets = totalPositiveAssets.add(amount);
      addToBucket(assetTypeBuckets, vehicle.type, amount);

      const institution = vehicle.institution.trim();
      if (institution.length > 0) {
        addToBucket(institutionBuckets, institution, amount);
      }
    }

    if (!totalPositiveAssets.isPositive()) {
      return {
        totalPositiveAssetsCents: 0,
        byAssetType: [],
        byInstitution: [],
      };
    }

    const byAssetType = buildSortedSlices(
      assetTypeBuckets,
      totalPositiveAssets,
      (key) => resolveAssetTypeSliceLabel(key, vehicleTypeLabels),
    );

    const byInstitution = buildSortedSlices(
      institutionBuckets,
      totalPositiveAssets,
      (key) => key,
    );

    return {
      totalPositiveAssetsCents: totalPositiveAssets.cents,
      byAssetType,
      byInstitution,
    };
  }
}
