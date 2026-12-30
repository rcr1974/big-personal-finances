import { AlertTriangle } from "lucide-react";
import type { ListCatalogOptionsResponseDto } from "@/shared/contracts/catalog-options.contract";
import type { StressTestVehicleImpactDto } from "@/shared/contracts/stress-test.contract";
import {
  formatBpsToPercent,
  formatCentsToEur,
  getVehicleTypeShortLabel,
} from "@/shared/formatters";
import { DataTableCell, DataTableRow } from "@/ui/components/DataTableCard";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import {
  STRESS_PROXY_SHORT_LABELS,
  formatDegradationReason,
  formatVehicleDiagnosticsSummary,
  getStressBucketShortLabel,
  isDegradedStatisticalWarning,
} from "@/ui/features/stress-test/stress-test.helpers";
import { cn } from "@/ui/lib/utils";

export interface SensitivityVehicleRowProps {
  readonly vehicle: StressTestVehicleImpactDto;
  readonly catalogOptions?: ListCatalogOptionsResponseDto | undefined;
  readonly onConfigureVehicle: (vehicle: StressTestVehicleImpactDto) => void;
}

function SourceBadgeCell({
  vehicle,
}: {
  readonly vehicle: StressTestVehicleImpactDto;
}) {
  if (vehicle.resolvedSource === "real_data") {
    return <Badge variant="positive">Dato real</Badge>;
  }
  if (vehicle.resolvedSource === "manual_override") {
    return <Badge variant="warning">Manual</Badge>;
  }
  const degradationText = formatDegradationReason(vehicle);
  return (
    <div className="space-y-1">
      <Badge variant="brand">
        Proxy · {STRESS_PROXY_SHORT_LABELS[vehicle.effectiveProxyKey]}
      </Badge>
      {degradationText !== null && (
        <p className="text-[11px] leading-4 text-ink-muted">{degradationText}</p>
      )}
    </div>
  );
}

export function SensitivityVehicleRow({
  vehicle,
  catalogOptions,
  onConfigureVehicle,
}: SensitivityVehicleRowProps) {
  const isStatisticalWarning = isDegradedStatisticalWarning(vehicle);
  const lossBarPercent = Math.min(
    100,
    Math.max(0, Math.round(vehicle.lossContributionBps / 100)),
  );
  const isConservativeAlert =
    vehicle.isHighRiskContributor &&
    (vehicle.bucketKey === "safety_liquidity" ||
      vehicle.bucketKey === "defensive_income");
  const shockToneClass =
    vehicle.estimatedShockBps < 0
      ? "text-negative"
      : vehicle.estimatedShockBps > 0
        ? "text-positive-text"
        : "text-ink-muted";

  return (
    <DataTableRow>
      <DataTableCell>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-ink-primary">
              {vehicle.vehicleName}
            </span>
            {isConservativeAlert && <Badge variant="warning">Alerta</Badge>}
          </div>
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
      </DataTableCell>
      <DataTableCell align="right" className="tabular-nums">
        <div className="font-medium text-ink-primary">
          {formatCentsToEur(vehicle.currentValueCents)}
        </div>
        <div className="text-xs text-ink-muted">
          {formatBpsToPercent(vehicle.portfolioWeightBps, { decimals: 1 })}
        </div>
      </DataTableCell>
      <DataTableCell>
        <SourceBadgeCell vehicle={vehicle} />
      </DataTableCell>
      <DataTableCell className="tabular-nums">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-xs",
            isStatisticalWarning
              ? "font-medium text-warning-text"
              : "text-ink-secondary",
          )}
        >
          <span>{formatVehicleDiagnosticsSummary(vehicle)}</span>
          {isStatisticalWarning && (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          )}
        </span>
      </DataTableCell>
      <DataTableCell align="right" className={cn("font-semibold tabular-nums", shockToneClass)}>
        {formatBpsToPercent(vehicle.estimatedShockBps, { decimals: 1, showSign: vehicle.estimatedShockBps > 0 })}
      </DataTableCell>
      <DataTableCell align="right" className={cn("font-semibold tabular-nums", shockToneClass)}>
        {formatCentsToEur(vehicle.estimatedImpactCents, { showSign: vehicle.estimatedImpactCents > 0 })}
      </DataTableCell>
      <DataTableCell align="right" className="tabular-nums">
        <div className="inline-flex items-center justify-end gap-2">
          <div aria-hidden="true" className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-subtle">
            <div
              className={cn("h-full rounded-full", isConservativeAlert ? "bg-warning" : "bg-negative")}
              style={{ width: `${lossBarPercent}%` }}
            />
          </div>
          <span className="w-12 text-right text-xs font-medium text-ink-primary">
            {formatBpsToPercent(vehicle.lossContributionBps, { decimals: 1 })}
          </span>
        </div>
      </DataTableCell>
      <DataTableCell align="right">
        <Button type="button" variant="ghost" size="sm" onClick={() => onConfigureVehicle(vehicle)}>
          Configurar
        </Button>
      </DataTableCell>
    </DataTableRow>
  );
}
