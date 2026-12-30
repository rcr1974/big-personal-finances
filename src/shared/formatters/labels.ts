import type {
  AccountType,
  GoalStatus,
  PatrimonialBucket,
  VehicleType,
} from "@/shared/contracts/enums.contract";

export const ACCOUNT_TYPE_LABELS: {
  readonly checking: string;
  readonly savings: string;
  readonly cash: string;
  readonly broker_cash: string;
  readonly [key: string]: string | undefined;
} = {
  checking: "Corriente",
  savings: "Remunerada",
  cash: "Efectivo",
  broker_cash: "Efectivo Bróker",
};

export const VEHICLE_TYPE_LABELS: {
  readonly fund: string;
  readonly fund_portfolio: string;
  readonly etf: string;
  readonly stock: string;
  readonly pension_plan: string;
  readonly [key: string]: string | undefined;
} = {
  fund: "Fondo de inversión",
  fund_portfolio: "Cartera de fondos",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan de pensiones",
};

export const VEHICLE_TYPE_SHORT_LABELS: {
  readonly fund: string;
  readonly fund_portfolio: string;
  readonly etf: string;
  readonly stock: string;
  readonly pension_plan: string;
  readonly [key: string]: string | undefined;
} = {
  fund: "Fondo",
  fund_portfolio: "Cartera",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan de pensiones",
};

export function resolveAccountTypeLabel(
  type: AccountType,
  customLabels?: ReadonlyMap<string, string>,
): string {
  return customLabels?.get(type) ?? ACCOUNT_TYPE_LABELS[type] ?? type;
}

export function resolveVehicleTypeLabel(
  type: VehicleType,
  customLabels?: ReadonlyMap<string, string>,
): string {
  return customLabels?.get(type) ?? VEHICLE_TYPE_LABELS[type] ?? type;
}

export function resolveVehicleTypeShortLabel(
  type: VehicleType,
  customLabels?: ReadonlyMap<string, string>,
): string {
  return (
    customLabels?.get(type) ??
    VEHICLE_TYPE_SHORT_LABELS[type] ??
    VEHICLE_TYPE_LABELS[type] ??
    type
  );
}

export const GOAL_STATUS_LABELS: Readonly<Record<GoalStatus, string>> = {
  completed: "Completado",
  ahead: "Adelantado",
  on_track: "En ritmo",
  behind: "Atrasado",
  warning: "En alerta",
  exceeded: "Superado",
};

export const PATRIMONIAL_BUCKET_LABELS: Readonly<
  Record<PatrimonialBucket, string>
> = {
  safety_liquidity: "Cubo 1: Seguridad y liquidez",
  defensive_income: "Cubo 2: Renta defensiva y generación de renta",
  liquid_growth: "Cubo 3: Crecimiento líquido",
  alternatives_illiquid: "Cubo 4: Alternativos e ilíquidos",
};

export const PATRIMONIAL_BUCKET_SHORT_LABELS: Readonly<
  Record<PatrimonialBucket, string>
> = {
  safety_liquidity: "Cubo 1: Seguridad",
  defensive_income: "Cubo 2: Defensiva",
  liquid_growth: "Cubo 3: Crecimiento",
  alternatives_illiquid: "Cubo 4: Alternativos",
};

export const PATRIMONIAL_BUCKET_OPTIONS: readonly {
  readonly value: PatrimonialBucket;
  readonly label: string;
}[] = [
  {
    value: "safety_liquidity",
    label: PATRIMONIAL_BUCKET_LABELS.safety_liquidity,
  },
  {
    value: "defensive_income",
    label: PATRIMONIAL_BUCKET_LABELS.defensive_income,
  },
  {
    value: "liquid_growth",
    label: PATRIMONIAL_BUCKET_LABELS.liquid_growth,
  },
  {
    value: "alternatives_illiquid",
    label: PATRIMONIAL_BUCKET_LABELS.alternatives_illiquid,
  },
];
