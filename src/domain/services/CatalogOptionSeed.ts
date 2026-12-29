import {
  createCatalogOption,
  type CatalogOption,
} from "@/domain/entities/CatalogOption";
import type { CatalogType } from "@/shared/contracts/catalog-options.contract";

export interface DefaultCatalogOptionSeedSpec {
  readonly catalogType: CatalogType;
  readonly key: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly sortOrder: number;
}

export const DEFAULT_ACCOUNT_TYPE_SEEDS: readonly DefaultCatalogOptionSeedSpec[] =
  [
    {
      catalogType: "account_type",
      key: "checking",
      label: "Corriente",
      shortLabel: "Corriente",
      sortOrder: 0,
    },
    {
      catalogType: "account_type",
      key: "savings",
      label: "Remunerada",
      shortLabel: "Remunerada",
      sortOrder: 1,
    },
    {
      catalogType: "account_type",
      key: "cash",
      label: "Efectivo",
      shortLabel: "Efectivo",
      sortOrder: 2,
    },
    {
      catalogType: "account_type",
      key: "broker_cash",
      label: "Efectivo Bróker",
      shortLabel: "Ef. Bróker",
      sortOrder: 3,
    },
  ] as const;

export const DEFAULT_VEHICLE_TYPE_SEEDS: readonly DefaultCatalogOptionSeedSpec[] =
  [
    {
      catalogType: "vehicle_type",
      key: "fund",
      label: "Fondo de inversión",
      shortLabel: "Fondo",
      sortOrder: 0,
    },
    {
      catalogType: "vehicle_type",
      key: "fund_portfolio",
      label: "Cartera de fondos",
      shortLabel: "Cartera",
      sortOrder: 1,
    },
    {
      catalogType: "vehicle_type",
      key: "etf",
      label: "ETF",
      shortLabel: "ETF",
      sortOrder: 2,
    },
    {
      catalogType: "vehicle_type",
      key: "stock",
      label: "Acción",
      shortLabel: "Acción",
      sortOrder: 3,
    },
    {
      catalogType: "vehicle_type",
      key: "pension_plan",
      label: "Plan de pensiones",
      shortLabel: "Plan de pensiones",
      sortOrder: 4,
    },
  ] as const;

export const ALL_DEFAULT_CATALOG_OPTION_SEEDS: readonly DefaultCatalogOptionSeedSpec[] =
  [...DEFAULT_ACCOUNT_TYPE_SEEDS, ...DEFAULT_VEHICLE_TYPE_SEEDS];

export function buildDefaultCatalogOptions(
  userId: string,
  nowIso: string,
  generateId: () => string = () => crypto.randomUUID(),
): CatalogOption[] {
  return ALL_DEFAULT_CATALOG_OPTION_SEEDS.map((spec) =>
    createCatalogOption({
      id: generateId(),
      userId,
      catalogType: spec.catalogType,
      key: spec.key,
      label: spec.label,
      shortLabel: spec.shortLabel,
      sortOrder: spec.sortOrder,
      isSystem: true,
      isActive: true,
      nowIso,
    }),
  );
}

export function buildMissingDefaultCatalogOptions(
  userId: string,
  existing: readonly CatalogOption[],
  nowIso: string,
  generateId: () => string = () => crypto.randomUUID(),
): CatalogOption[] {
  const existingPairs = new Set(
    existing.map((item) => `${item.catalogType}::${item.key}`),
  );

  return ALL_DEFAULT_CATALOG_OPTION_SEEDS.filter(
    (spec) => !existingPairs.has(`${spec.catalogType}::${spec.key}`),
  ).map((spec) =>
    createCatalogOption({
      id: generateId(),
      userId,
      catalogType: spec.catalogType,
      key: spec.key,
      label: spec.label,
      shortLabel: spec.shortLabel,
      sortOrder: spec.sortOrder,
      isSystem: true,
      isActive: true,
      nowIso,
    }),
  );
}
