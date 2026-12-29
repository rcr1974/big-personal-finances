import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { StressTestVehicleImpactDto } from "@/shared/contracts/stress-test.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  getVehicleTypeShortLabel,
} from "@/shared/formatters";
import { Badge } from "@/ui/components/ui/badge";
import {
  STRESS_DRAWER_MIN_COMMON_MONTHS,
  STRESS_DRAWER_MIN_DOWN_MONTHS,
  getVehicleDiagnosticsPresentation,
} from "@/ui/features/stress-test/modals/stress-test-modals.helpers";
import { getStressBucketShortLabel } from "@/ui/features/stress-test/stress-test.helpers";
import { cn } from "@/ui/lib/utils";

export interface AssumptionDiagnosticsCardProps {
  readonly vehicle: StressTestVehicleImpactDto;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
}

export function AssumptionDiagnosticsCard({
  vehicle,
  catalogOptions,
}: AssumptionDiagnosticsCardProps) {
  const presentation = getVehicleDiagnosticsPresentation(vehicle);
  const { diagnostics } = vehicle;
  const isConservativeAlert =
    vehicle.isHighRiskContributor &&
    (vehicle.bucketKey === "safety_liquidity" ||
      vehicle.bucketKey === "defensive_income");

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 rounded-control border border-border bg-surface-subtle/50 p-3.5">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm font-semibold text-ink-primary">
            {vehicle.vehicleName}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
            <span>
              {getVehicleTypeShortLabel(vehicle.vehicleType, catalogOptions)} ·{" "}
              {vehicle.institution}
            </span>
            <Badge
              variant={isConservativeAlert ? "warning" : "neutral"}
              className="text-[10px]"
            >
              {getStressBucketShortLabel(vehicle.bucketKey)}
            </Badge>
          </div>
        </div>
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-sm font-semibold text-ink-primary">
            {formatCentsToEur(vehicle.currentValueCents)}
          </p>
          <p className="text-xs text-ink-muted">
            ({formatBpsToPercent(vehicle.portfolioWeightBps, { decimals: 1 })})
          </p>
        </div>
      </div>

      <section
        aria-label="Diagnóstico del histórico propio"
        className="space-y-3 rounded-control border border-border bg-surface p-4"
      >
        <div className="space-y-1.5">
          <h3 className="text-[13px] font-semibold text-ink-primary">
            Calidad del histórico propio frente a MSCI World (EUR)
          </h3>
          <Badge variant={presentation.badgeVariant}>
            {presentation.badgeLabel}
          </Badge>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-control border border-border bg-surface-subtle/40 p-2.5">
            <p className="text-[11px] text-ink-muted">Muestra común</p>
            <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-ink-primary tabular-nums">
              <span>{diagnostics.commonMonthsCount} meses</span>
              {presentation.sampleHealthy ? (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-positive"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">
              {diagnostics.downMonthsCount} bajistas (≥
              {STRESS_DRAWER_MIN_COMMON_MONTHS}m / ≥
              {STRESS_DRAWER_MIN_DOWN_MONTHS})
            </p>
          </div>

          <div className="rounded-control border border-border bg-surface-subtle/40 p-2.5">
            <p className="text-[11px] text-ink-muted">Ajuste R²</p>
            <p
              className={cn(
                "mt-1 inline-flex items-center gap-1 text-sm font-semibold tabular-nums",
                presentation.rSquaredHealthy
                  ? "text-ink-primary"
                  : "text-warning-ink",
              )}
            >
              <span>
                {formatBpsToPercent(diagnostics.rSquaredBps, { decimals: 1 })}
              </span>
              {!presentation.rSquaredHealthy && (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">mín. 30,0%</p>
          </div>

          <div className="rounded-control border border-border bg-surface-subtle/40 p-2.5">
            <p className="text-[11px] text-ink-muted">Downside Capture</p>
            <p className="mt-1 text-sm font-semibold text-ink-primary tabular-nums">
              {formatBpsToPercent(diagnostics.downsideCaptureBps, {
                decimals: 1,
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Histórico propio
            </p>
          </div>
        </div>

        {presentation.explanation !== null && (
          <div className="rounded-control border border-warning/25 bg-warning-soft/55 px-3 py-2.5 text-xs leading-relaxed text-warning-ink">
            {presentation.explanation}
          </div>
        )}
      </section>
    </div>
  );
}
