import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type {
  AccountType,
  PatrimonialBucket,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import {
  getAccountTypeLabel,
  getVehicleTypeShortLabel,
} from "@/shared/formatters";

export const BUCKET_ORDER: readonly PatrimonialBucket[] = [
  "safety_liquidity",
  "defensive_income",
  "liquid_growth",
  "alternatives_illiquid",
] as const;

export const BUCKET_COLORS: Readonly<Record<PatrimonialBucket, string>> = {
  safety_liquidity: "var(--color-series-1)",
  defensive_income: "var(--color-series-2)",
  liquid_growth: "var(--color-series-3)",
  alternatives_illiquid: "var(--color-series-4)",
};

export const BUCKET_CHART_LABELS: Readonly<Record<PatrimonialBucket, string>> =
  {
    safety_liquidity: "Cubo 1 · Seguridad",
    defensive_income: "Cubo 2 · Defensiva",
    liquid_growth: "Cubo 3 · Crecimiento",
    alternatives_illiquid: "Cubo 4 · Alternativos",
  };

export const BUCKET_ORDER_NUMBER: Readonly<Record<PatrimonialBucket, number>> =
  {
    safety_liquidity: 1,
    defensive_income: 2,
    liquid_growth: 3,
    alternatives_illiquid: 4,
  };

export const DEFAULT_BUCKET_TARGETS_UI: Readonly<
  Record<
    PatrimonialBucket,
    { readonly targetBps: number; readonly toleranceBps: number }
  >
> = {
  safety_liquidity: { targetBps: 1500, toleranceBps: 500 },
  defensive_income: { targetBps: 3500, toleranceBps: 500 },
  liquid_growth: { targetBps: 4000, toleranceBps: 500 },
  alternatives_illiquid: { targetBps: 1000, toleranceBps: 500 },
};

export function formatBucketAssetType(
  assetKind: "account" | "vehicle",
  assetType: AccountType | VehicleType,
  catalogOptions?: ListCatalogOptionsResponseDto | undefined,
): string {
  if (assetKind === "account") {
    return getAccountTypeLabel(assetType, catalogOptions);
  }
  return getVehicleTypeShortLabel(assetType, catalogOptions);
}

export function getBucketsErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}
