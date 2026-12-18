import type { AccountType } from "@/shared/contracts/enums.contract";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Corriente",
  savings: "Remunerada",
  cash: "Efectivo",
  broker_cash: "Efectivo Bróker",
};

export const ACCOUNT_TYPE_OPTIONS: readonly {
  value: AccountType;
  label: string;
}[] = [
  { value: "checking", label: ACCOUNT_TYPE_LABELS.checking },
  { value: "savings", label: ACCOUNT_TYPE_LABELS.savings },
  { value: "cash", label: ACCOUNT_TYPE_LABELS.cash },
  { value: "broker_cash", label: ACCOUNT_TYPE_LABELS.broker_cash },
];

export function getCurrentYearMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}
