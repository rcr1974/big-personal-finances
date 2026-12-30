import { deterministicUuid, monthStartIso } from "./utils.mjs";

const SYSTEM_ACCOUNT_TYPE_SEEDS = [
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
];

const SYSTEM_VEHICLE_TYPE_SEEDS = [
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
];

export function buildSyntheticCatalogOptions(timeline) {
  const createdAt = monthStartIso(timeline.startYm);
  const updatedAt = timeline.exportedAt;

  return [...SYSTEM_ACCOUNT_TYPE_SEEDS, ...SYSTEM_VEHICLE_TYPE_SEEDS].map(
    (seed) => ({
      id: deterministicUuid(`catalog_option:${seed.catalogType}:${seed.key}`),
      catalogType: seed.catalogType,
      key: seed.key,
      label: seed.label,
      shortLabel: seed.shortLabel,
      sortOrder: seed.sortOrder,
      isSystem: true,
      isActive: true,
      createdAt,
      updatedAt,
    }),
  );
}
