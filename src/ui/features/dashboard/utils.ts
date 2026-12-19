import type {
  AccountType,
  GoalStatus,
} from "@/shared/contracts/enums.contract";
import type { KpiCardTone } from "@/ui/components/KpiCard";
import type { PercentBadgeVariant } from "@/ui/components/PercentBadge";
import type { BadgeProps } from "@/ui/components/ui/badge";

export const ACCOUNT_TYPE_LABELS: Readonly<Record<AccountType, string>> = {
  checking: "Corriente",
  savings: "Remunerada",
  cash: "Efectivo",
  broker_cash: "Efectivo Bróker",
};

export const GOAL_STATUS_CONFIG: Readonly<
  Record<
    GoalStatus,
    {
      label: string;
      badgeVariant: NonNullable<BadgeProps["variant"]>;
    }
  >
> = {
  completed: { label: "Completado", badgeVariant: "positive" },
  ahead: { label: "Adelantado", badgeVariant: "positive" },
  on_track: { label: "En ritmo", badgeVariant: "brand" },
  behind: { label: "Atrasado", badgeVariant: "warning" },
  warning: { label: "En alerta", badgeVariant: "warning" },
  exceeded: { label: "Superado", badgeVariant: "negative" },
};

const ASSET_TYPE_COLORS: Readonly<Record<string, string>> = {
  fund: "var(--color-brand)",
  etf: "var(--color-action)",
  liquidity: "var(--color-positive)",
  pension_plan: "var(--color-warning)",
  stock: "var(--color-ink-secondary)",
};

const DISTRIBUTION_PALETTE = [
  "var(--color-brand)",
  "var(--color-action)",
  "var(--color-positive)",
  "var(--color-warning)",
  "var(--color-ink-secondary)",
  "var(--color-ink-muted)",
] as const;

export function getSliceColor(
  mode: "byAssetType" | "byInstitution",
  key: string,
  index: number,
): string {
  if (mode === "byAssetType") {
    const mapped = ASSET_TYPE_COLORS[key];
    if (mapped !== undefined) {
      return mapped;
    }
  }

  return (
    DISTRIBUTION_PALETTE[index % DISTRIBUTION_PALETTE.length] ??
    "var(--color-brand)"
  );
}

export function getDeltaBadgeVariant(value: number): PercentBadgeVariant {
  if (value > 0) {
    return "positive";
  }
  if (value < 0) {
    return "negative";
  }
  return "neutral";
}

export function getSavingsTone(cents: number): KpiCardTone {
  if (cents > 0) {
    return "positive";
  }
  if (cents < 0) {
    return "negative";
  }
  return "default";
}

export function getDashboardErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return fallback;
}
