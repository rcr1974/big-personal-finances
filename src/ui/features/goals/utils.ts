import type {
  GoalScope,
  GoalStatus,
  GoalType,
  VehicleType,
} from "@/shared/contracts/enums.contract";
import { GOAL_STATUS_LABELS } from "@/shared/formatters";
import type { BadgeProps } from "@/ui/components/ui/badge";

export const GOAL_TYPE_LABELS: Readonly<Record<GoalType, string>> = {
  annual_savings: "Ahorro y aportaciones anuales",
  net_worth_target: "Meta de patrimonio / colchón",
  spending_cap: "Techo de gasto anual",
};

export const GOAL_TYPE_OPTIONS: ReadonlyArray<{
  value: GoalType;
  label: string;
}> = [
  { value: "annual_savings", label: GOAL_TYPE_LABELS.annual_savings },
  { value: "net_worth_target", label: GOAL_TYPE_LABELS.net_worth_target },
  { value: "spending_cap", label: GOAL_TYPE_LABELS.spending_cap },
];

export const GOAL_TYPE_SECTIONS: ReadonlyArray<{
  type: GoalType;
  title: string;
}> = [
  {
    type: "annual_savings",
    title: "Ahorro y Aportaciones (Acumulativo anual)",
  },
  {
    type: "net_worth_target",
    title: "Metas de Patrimonio y Colchón (Foto actual)",
  },
  {
    type: "spending_cap",
    title: "Techos de Gasto (Límite anual)",
  },
];

export const GOAL_SCOPE_LABELS: Readonly<Record<GoalScope, string>> = {
  global: "Global",
  accounts: "Cuentas específicas",
  vehicles: "Vehículos específicos",
  vehicle_types: "Tipos de vehículo",
};

export function getAllowedScopesForType(type: GoalType): readonly GoalScope[] {
  if (type === "spending_cap") {
    return ["global", "accounts"];
  }
  return ["global", "accounts", "vehicles", "vehicle_types"];
}

export const GOAL_STATUS_CONFIG: Readonly<
  Record<
    GoalStatus,
    {
      label: string;
      badgeVariant: NonNullable<BadgeProps["variant"]>;
    }
  >
> = {
  completed: { label: GOAL_STATUS_LABELS.completed, badgeVariant: "positive" },
  ahead: { label: GOAL_STATUS_LABELS.ahead, badgeVariant: "positive" },
  on_track: { label: GOAL_STATUS_LABELS.on_track, badgeVariant: "brand" },
  behind: { label: GOAL_STATUS_LABELS.behind, badgeVariant: "warning" },
  warning: { label: GOAL_STATUS_LABELS.warning, badgeVariant: "warning" },
  exceeded: { label: GOAL_STATUS_LABELS.exceeded, badgeVariant: "negative" },
};

export const GOAL_VEHICLE_TYPE_OPTIONS: ReadonlyArray<{
  value: VehicleType;
  label: string;
}> = [
  { value: "fund", label: "Fondo de inversión" },
  { value: "etf", label: "ETF" },
  { value: "stock", label: "Acción" },
  { value: "pension_plan", label: "Plan de pensiones" },
];

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function getGoalErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}
