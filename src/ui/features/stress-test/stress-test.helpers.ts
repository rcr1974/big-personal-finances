import type {
  PatrimonialBucket,
  StressTestProxyKey,
  StressTestResolvedSource,
} from "@/shared/contracts/enums.contract";
import {
  DEFAULT_STRESS_SHOCK_BPS,
  EvaluateStressTestInputSchema,
  type StressTestBucketImpactDto,
  type StressTestRunwayDto,
  type StressTestVehicleImpactDto,
} from "@/shared/contracts/stress-test.contract";
import {
  formatBpsToPercent,
  parsePercentInputToBps,
} from "@/shared/formatters";
import type { KpiCardTone } from "@/ui/components/KpiCard";
import type { PercentBadgeVariant } from "@/ui/components/PercentBadge";

export { DEFAULT_STRESS_SHOCK_BPS };
export type StressTestTab = "sensitivity" | "crisis";
export type StressBucketFilter = "all" | PatrimonialBucket | "unassigned";
export type StressSourceFilter = "all" | StressTestResolvedSource;
export type SensitivitySortKey = "loss_desc" | "shock_desc" | "value_desc";

export const SENSITIVITY_SHOCK_PRESETS = [
  { shockBps: -1000, label: "-10%" },
  { shockBps: -2000, label: "-20%" },
  { shockBps: -3000, label: "-30%" },
] as const;

export const BUCKET_ORDER_KEYS: readonly PatrimonialBucket[] = [
  "safety_liquidity",
  "defensive_income",
  "liquid_growth",
  "alternatives_illiquid",
] as const;

export const STRESS_BUCKET_SHORT_LABELS: Readonly<
  Record<PatrimonialBucket, string>
> = {
  safety_liquidity: "Seguridad",
  defensive_income: "Defensiva",
  liquid_growth: "Crecimiento",
  alternatives_illiquid: "Alternativos",
};

export const STRESS_BUCKET_FULL_LABELS: Readonly<
  Record<PatrimonialBucket, string>
> = {
  safety_liquidity: "Seguridad y liquidez",
  defensive_income: "Renta defensiva",
  liquid_growth: "Crecimiento líquido",
  alternatives_illiquid: "Alternativos e ilíquidos",
};

export const STRESS_PROXY_SHORT_LABELS: Readonly<
  Record<StressTestProxyKey, string>
> = {
  equity_global_eur: "RV Global",
  bond_eur_aggregate: "RF EUR",
  cash_money_market_eur: "Monetario",
  mixed_balanced_eur: "Mixto 60/40",
  gold_eur: "Oro EUR",
  alternatives_illiquid: "Alternativos",
};

export const SENSITIVITY_SORT_OPTIONS: readonly {
  readonly value: SensitivitySortKey;
  readonly label: string;
}[] = [
  { value: "loss_desc", label: "Mayor pérdida €" },
  { value: "shock_desc", label: "Mayor caída %" },
  { value: "value_desc", label: "Mayor valor actual" },
] as const;

export function getStressBucketShortLabel(
  bucketKey: PatrimonialBucket | null,
): string {
  return bucketKey === null
    ? "Sin asignar"
    : STRESS_BUCKET_SHORT_LABELS[bucketKey];
}

export function getStressBucketFullLabel(
  bucketKey: PatrimonialBucket | null,
): string {
  return bucketKey === null
    ? "Sin asignar"
    : STRESS_BUCKET_FULL_LABELS[bucketKey];
}

const SHOCK_BPS_SCHEMA = EvaluateStressTestInputSchema.shape.shockBps.unwrap();
const CUSTOM_EXPENSE_SCHEMA =
  EvaluateStressTestInputSchema.shape.customMonthlyExpenseCents.unwrap();

export function parseAndValidateCustomShockInput(raw: string): {
  readonly shockBps: number | null;
  readonly error: string | null;
} {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { shockBps: null, error: null };
  }
  const parsedBps = parsePercentInputToBps(trimmed);
  if (parsedBps === null) {
    return {
      shockBps: null,
      error: "Introduce una caída válida entre -1% y -90% (ej. -25).",
    };
  }
  const validated = SHOCK_BPS_SCHEMA.safeParse(parsedBps);
  if (!validated.success) {
    return {
      shockBps: null,
      error: "La caída simulada debe estar entre -1% y -90%.",
    };
  }
  return { shockBps: validated.data, error: null };
}

export function validateCustomExpenseCents(
  cents: number | null,
): string | null {
  if (cents === null) {
    return null;
  }
  const validated = CUSTOM_EXPENSE_SCHEMA.safeParse(cents);
  return validated.success
    ? null
    : "Introduce un gasto mensual mayor que 0,00 €.";
}

export function getExpenseHelperText(
  runway: StressTestRunwayDto,
  hasCustomOverride: boolean,
): string {
  if (hasCustomOverride) {
    return "Gasto personalizado activo";
  }
  if (runway.closedMonthsSampleCount === 1) {
    return "Media último mes cerrado";
  }
  if (runway.closedMonthsSampleCount > 1) {
    return `Media últimos ${runway.closedMonthsSampleCount} meses cerrados`;
  }
  return "Sin meses cerrados · introduce un gasto";
}

export function formatTenthsSpanish(tenths: number): string {
  const safe = Math.max(0, Math.trunc(tenths));
  return `${Math.floor(safe / 10)},${safe % 10}`;
}

export function formatRunwayMonths(tenths: number | null): string {
  if (tenths === null) {
    return "N/D";
  }
  const formatted = formatTenthsSpanish(tenths);
  return tenths === 10 ? `${formatted} mes` : `${formatted} meses`;
}

export function formatRunwayYears(tenths: number | null): string | null {
  if (tenths === null) {
    return null;
  }
  const yearTenths = Math.floor((Math.max(0, Math.trunc(tenths)) + 6) / 12);
  const formatted = formatTenthsSpanish(yearTenths);
  return yearTenths === 10 ? `${formatted} año` : `${formatted} años`;
}

export function sortBucketsCanonical<
  T extends { readonly bucketKey: PatrimonialBucket | null },
>(buckets: readonly T[]): T[] {
  const orderMap = new Map<PatrimonialBucket, number>(
    BUCKET_ORDER_KEYS.map((key, index) => [key, index]),
  );
  const fallbackOrder = BUCKET_ORDER_KEYS.length;
  const unassignedOrder = fallbackOrder + 1;
  return [...buckets].sort((a, b) => {
    const aOrder =
      a.bucketKey === null
        ? unassignedOrder
        : (orderMap.get(a.bucketKey) ?? fallbackOrder);
    const bOrder =
      b.bucketKey === null
        ? unassignedOrder
        : (orderMap.get(b.bucketKey) ?? fallbackOrder);
    return aOrder - bOrder;
  });
}

export function getSignedKpiTone(value: number): KpiCardTone {
  if (value < 0) {
    return "negative";
  }
  if (value > 0) {
    return "positive";
  }
  return "default";
}

export function getDrawdownBadgeVariant(drawdownBps: number): PercentBadgeVariant {
  if (drawdownBps < 0) {
    return "negative";
  }
  if (drawdownBps > 0) {
    return "positive";
  }
  return "neutral";
}

export function formatDegradationReason(
  vehicle: StressTestVehicleImpactDto,
): string | null {
  if (vehicle.degradationReason === null) {
    return null;
  }
  const { diagnostics } = vehicle;
  switch (vehicle.degradationReason) {
    case "low_r_squared":
      return `R² ${formatBpsToPercent(diagnostics.rSquaredBps, { decimals: 0 })} < 30% · usa proxy`;
    case "insufficient_sample":
      return `Muestra ${diagnostics.commonMonthsCount}m (${diagnostics.downMonthsCount} baj.) · usa proxy`;
    case "no_analysis_instrument":
      return "Sin histórico en Análisis · usa proxy";
    case "missing_capture_ratio":
      return "Sin Downside Capture · usa proxy";
    case "incomplete_crisis_window":
      return "Ventana incompleta · usa proxy";
    case "forced_proxy":
      return "Proxy manual configurado";
  }
}

export function isDegradedStatisticalWarning(
  vehicle: StressTestVehicleImpactDto,
): boolean {
  return (
    vehicle.degradationReason === "low_r_squared" ||
    vehicle.degradationReason === "insufficient_sample"
  );
}

export function formatVehicleDiagnosticsSummary(
  vehicle: StressTestVehicleImpactDto,
): string {
  if (vehicle.resolvedSource === "manual_override") {
    return `${formatBpsToPercent(vehicle.effectiveSensitivityBps, { decimals: 0 })} · Estimación fija`;
  }
  const { diagnostics } = vehicle;
  if (diagnostics.commonMonthsCount > 0) {
    const capture = formatBpsToPercent(
      diagnostics.downsideCaptureBps ?? vehicle.effectiveSensitivityBps,
      { decimals: 0 },
    );
    const r2 = formatBpsToPercent(diagnostics.rSquaredBps, { decimals: 0 });
    return `${capture} · R² ${r2} · ${diagnostics.commonMonthsCount}m (${diagnostics.downMonthsCount} baj.)`;
  }
  return `${formatBpsToPercent(vehicle.effectiveSensitivityBps, { decimals: 0 })} · Proxy por defecto`;
}

export interface FilterSensitivityVehiclesParams {
  readonly bucketFilter: StressBucketFilter;
  readonly sourceFilter: StressSourceFilter;
  readonly sortBy: SensitivitySortKey;
}

export function filterAndSortSensitivityVehicles(
  vehicles: readonly StressTestVehicleImpactDto[],
  { bucketFilter, sourceFilter, sortBy }: FilterSensitivityVehiclesParams,
): StressTestVehicleImpactDto[] {
  const filtered = vehicles.filter((vehicle) => {
    if (bucketFilter === "unassigned" && vehicle.bucketKey !== null) {
      return false;
    }
    if (
      bucketFilter !== "all" &&
      bucketFilter !== "unassigned" &&
      vehicle.bucketKey !== bucketFilter
    ) {
      return false;
    }
    return sourceFilter === "all" || vehicle.resolvedSource === sourceFilter;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === "shock_desc") {
      return (
        a.estimatedShockBps - b.estimatedShockBps ||
        a.estimatedImpactCents - b.estimatedImpactCents
      );
    }
    if (sortBy === "value_desc") {
      return (
        b.currentValueCents - a.currentValueCents ||
        a.estimatedImpactCents - b.estimatedImpactCents
      );
    }
    return (
      a.estimatedImpactCents - b.estimatedImpactCents ||
      b.currentValueCents - a.currentValueCents
    );
  });
}

export function countTotalAccounts(
  buckets: readonly StressTestBucketImpactDto[],
): number {
  return buckets.reduce((sum, bucket) => sum + bucket.accountsCount, 0);
}

export function getStressTestErrorMessage(
  error: unknown,
  fallback: string,
): string {
  return error instanceof Error && error.message.length > 0
    ? error.message
    : fallback;
}
