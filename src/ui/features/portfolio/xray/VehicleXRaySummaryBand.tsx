import type { InstrumentXRaySnapshotDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import {
  buildAssetAllocationSegments,
  computeAssetAllocationTotalBps,
  XRAY_SECTOR_LABELS,
} from "@/ui/components/domain/historical/xray/xray-formatters";
import { countHoldingsByOrigin, getTopSectors } from "./vehicle-xray.helpers";

export interface VehicleXRaySummaryBandProps {
  readonly snapshot: InstrumentXRaySnapshotDto;
}

export function VehicleXRaySummaryBand({
  snapshot,
}: VehicleXRaySummaryBandProps) {
  const segments = buildAssetAllocationSegments(snapshot.assetAllocation);
  const allocationTotalBps = computeAssetAllocationTotalBps(
    snapshot.assetAllocation,
  );
  const activeSegments = segments.filter((segment) => (segment.bps ?? 0) > 0);
  const topSectors = getTopSectors(snapshot.sectorWeights, 3);
  const { yahooCount, manualCount } = countHoldingsByOrigin(
    snapshot.topHoldings,
  );
  const holdingsCount = snapshot.topHoldings.length;

  return (
    <div className="grid grid-cols-1 gap-4 rounded-control border border-border bg-surface-subtle/40 p-4 md:grid-cols-3">
      <div className="space-y-2">
        <p className="text-xs font-medium text-ink-secondary">
          Reparto de activos
        </p>
        {allocationTotalBps !== null && allocationTotalBps > 0 ? (
          <>
            <div
              role="img"
              aria-label="Barra de reparto por clase de activo"
              className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-surface-subtle"
            >
              {activeSegments.map((segment) => {
                const widthPercent =
                  ((segment.bps ?? 0) / allocationTotalBps) * 100;
                return (
                  <div
                    key={segment.key}
                    className={`h-full first:rounded-l-full last:rounded-r-full ${segment.barClassName}`}
                    style={{
                      width: `${widthPercent}%`,
                      minWidth: widthPercent > 0 ? "3px" : undefined,
                    }}
                  />
                );
              })}
            </div>
            <p className="text-xs text-ink-secondary tabular-nums">
              {activeSegments
                .map(
                  (segment) =>
                    `${formatBpsToPercent(segment.bps)} ${segment.label}`,
                )
                .join(" · ")}
            </p>
          </>
        ) : (
          <p className="text-xs text-ink-muted">Sin reparto registrado</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-ink-secondary">
          Principales sectores
        </p>
        {topSectors.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {topSectors.map((sector) => (
              <span
                key={sector.sector}
                className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-primary tabular-nums"
              >
                {XRAY_SECTOR_LABELS[sector.sector]}{" "}
                {formatBpsToPercent(sector.weightBps)}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-muted">Sin sectores registrados</p>
        )}
      </div>

      <div className="space-y-1 md:text-right">
        <p className="text-xs font-medium text-ink-secondary">
          Posiciones registradas
        </p>
        <p className="text-sm font-semibold text-ink-primary tabular-nums">
          {holdingsCount}{" "}
          {holdingsCount === 1 ? "posición" : "posiciones"} ·{" "}
          {formatBpsToPercent(snapshot.totalHoldingsWeightBps)} del total
        </p>
        <p className="text-xs text-ink-muted tabular-nums">
          {yahooCount} Yahoo · {manualCount}{" "}
          {manualCount === 1 ? "Manual" : "Manuales"}
        </p>
      </div>
    </div>
  );
}
