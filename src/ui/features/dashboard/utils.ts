import type { GoalStatus } from "@/shared/contracts/enums.contract";
import {
  ACCOUNT_TYPE_LABELS,
  GOAL_STATUS_LABELS,
} from "@/shared/formatters";
import type { KpiCardTone } from "@/ui/components/KpiCard";
import type { PercentBadgeVariant } from "@/ui/components/PercentBadge";
import type { BadgeProps } from "@/ui/components/ui/badge";

export { ACCOUNT_TYPE_LABELS };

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

const ASSET_TYPE_COLORS: Readonly<Record<string, string>> = {
  fund: "var(--color-brand)",
  fund_portfolio: "var(--color-series-4)",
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
