import type {
  AccountType,
  GoalStatus,
} from "@/shared/contracts/enums.contract";

export const ACCOUNT_TYPE_LABELS: Readonly<Record<AccountType, string>> = {
  checking: "Corriente",
  savings: "Remunerada",
  cash: "Efectivo",
  broker_cash: "Efectivo Bróker",
};

export const GOAL_STATUS_LABELS: Readonly<Record<GoalStatus, string>> = {
  completed: "Completado",
  ahead: "Adelantado",
  on_track: "En ritmo",
  behind: "Atrasado",
  warning: "En alerta",
  exceeded: "Superado",
};
