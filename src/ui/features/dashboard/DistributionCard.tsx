import { PieChart } from "lucide-react";
import { useState } from "react";
import type { GetDashboardSnapshotResponseDto } from "@/shared/contracts/dashboard.contract";
import { formatCentsToEur, formatRatioToPercent } from "@/shared/formatters";
import { EmptyState } from "@/ui/components/EmptyState";
import { Skeleton } from "@/ui/components/ui/skeleton";
import { getSliceColor } from "@/ui/features/dashboard/utils";
import { cn } from "@/ui/lib/utils";

type DistributionMode = "byAssetType" | "byInstitution";

const MODE_OPTIONS: ReadonlyArray<{ value: DistributionMode; label: string }> = [
  { value: "byAssetType", label: "Por tipo" },
  { value: "byInstitution", label: "Por entidad" },
];

export interface DistributionCardProps {
  distribution: GetDashboardSnapshotResponseDto["distribution"] | undefined;
  isLoading: boolean;
}

export function DistributionCard({
  distribution,
  isLoading,
}: DistributionCardProps) {
  const [mode, setMode] = useState<DistributionMode>("byAssetType");

  const slices =
    distribution !== undefined
      ? mode === "byAssetType"
        ? distribution.byAssetType
        : distribution.byInstitution
      : [];

  const totalPositiveCents = distribution?.totalPositiveAssetsCents ?? 0;

  return (
    <section className="flex flex-col justify-between rounded-card border border-border bg-surface p-6 shadow-card">
      <div>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
              Distribución patrimonial
            </h2>
            <p className="text-[13px] text-ink-secondary">
              {mode === "byAssetType"
                ? "Peso actual por clase de activo"
                : "Peso actual por entidad financiera"}
            </p>
          </div>

          <div
            role="group"
            aria-label="Agrupación de distribución patrimonial"
            className="inline-flex shrink-0 items-center rounded-control border border-border bg-surface-subtle p-0.5"
          >
            {MODE_OPTIONS.map((option) => {
              const isActive = option.value === mode;
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={isLoading}
                  aria-pressed={isActive}
                  onClick={() => {
                    setMode(option.value);
                  }}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-soft",
                    isActive
                      ? "bg-surface text-ink-primary shadow-card"
                      : "text-ink-secondary hover:text-ink-primary",
                    isLoading && "cursor-not-allowed opacity-60",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div
            role="status"
            aria-label="Cargando distribución patrimonial"
            className="space-y-5"
          >
            <Skeleton className="h-2.5 w-full rounded-full" />
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
          </div>
        ) : slices.length === 0 || totalPositiveCents === 0 ? (
          <EmptyState
            icon={<PieChart className="h-5 w-5" />}
            title="Sin activos positivos todavía"
            description="Los porcentajes de distribución se calculan sobre cuentas y vehículos con saldo positivo."
            className="border-0 py-8 shadow-none"
          />
        ) : (
          <div className="space-y-5">
            <div
              aria-hidden="true"
              className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-surface-subtle"
            >
              {slices.map((slice, index) => {
                const widthPercent = Math.max(0, Math.min(100, slice.shareRatio * 100));
                return (
                  <div
                    key={`bar-${mode}-${slice.key}`}
                    style={{
                      width: `${widthPercent}%`,
                      backgroundColor: getSliceColor(mode, slice.key, index),
                    }}
                    className="h-full transition-[width] duration-200 first:rounded-l-full last:rounded-r-full"
                  />
                );
              })}
            </div>

            <ul className="space-y-3">
              {slices.map((slice, index) => {
                const color = getSliceColor(mode, slice.key, index);
                return (
                  <li
                    key={`${mode}-${slice.key}`}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate font-medium text-ink-primary">
                        {slice.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-baseline gap-3 text-right tabular-nums">
                      <span className="font-semibold text-ink-primary tabular-nums">
                        {formatCentsToEur(slice.amountCents)}
                      </span>
                      <span className="w-12 text-xs text-ink-muted tabular-nums">
                        {formatRatioToPercent(slice.shareRatio)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {!isLoading && slices.length > 0 && totalPositiveCents > 0 && (
        <div className="mt-5 flex items-center justify-between border-t border-border pt-3.5 text-xs">
          <span className="text-ink-muted">Activos positivos totales</span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {formatCentsToEur(totalPositiveCents)}
          </span>
        </div>
      )}
    </section>
  );
}
