import type {
  AccountType,
  GoalStatus,
  PatrimonialBucket,
  VehicleType,
} from "@/shared/contracts/enums.contract";

export const ACCOUNT_TYPE_LABELS: Readonly<Record<AccountType, string>> = {
  checking: "Corriente",
  savings: "Remunerada",
  cash: "Efectivo",
  broker_cash: "Efectivo Bróker",
};

export const VEHICLE_TYPE_LABELS: Readonly<Record<VehicleType, string>> = {
  fund: "Fondo de inversión",
  etf: "ETF",
  stock: "Acción",
  pension_plan: "Plan de pensiones",
};

export const VEHICLE_TYPE_SHORT_LABELS: Readonly<Record<VehicleType, string>> =
  {
    fund: "Fondo",
    etf: "ETF",
    stock: "Acción",
    pension_plan: "Plan de pensiones",
  };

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
