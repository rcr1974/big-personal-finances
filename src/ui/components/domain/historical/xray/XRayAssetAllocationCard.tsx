import type { XRayAssetAllocationDto } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import {
  buildAssetAllocationSegments,
  computeAssetAllocationTotalBps,
} from "@/ui/components/domain/historical/xray/xray-formatters";

export interface XRayAssetAllocationCardProps {
  readonly allocation: XRayAssetAllocationDto;
}

export function XRayAssetAllocationCard({
  allocation,
}: XRayAssetAllocationCardProps) {
  const segments = buildAssetAllocationSegments(allocation);
  const totalBps = computeAssetAllocationTotalBps(allocation);

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          Reparto por clase de activo
        </h2>
        {totalBps !== null && (
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {formatBpsToPercent(totalBps)}
          </span>
        )}
      </div>

      {totalBps === null || totalBps <= 0 ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-5 text-[13px] text-ink-secondary">
          Yahoo Finance no publica el reparto por clase de activo para este
          instrumento.
        </p>
      ) : (
        <div className="space-y-6">
          <div
            role="img"
            aria-label="Distribución porcentual por clase de activo"
            className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-subtle"
          >
            {segments
              .filter((segment) => (segment.bps ?? 0) > 0)
              .map((segment) => {
                const widthPercent = ((segment.bps ?? 0) / totalBps) * 100;
                return (
                  <div
                    key={segment.key}
                    className={`h-full first:rounded-l-full last:rounded-r-full ${segment.barClassName}`}
                    style={{
                      width: `${widthPercent}%`,
                      minWidth: widthPercent > 0 ? "3px" : undefined,
                    }}
                    title={`${segment.label}: ${formatBpsToPercent(segment.bps)}`}
                  />
                );
              })}
          </div>

          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {segments.map((segment) => (
              <div key={segment.key} className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs text-ink-secondary">
                  <span
                    aria-hidden="true"
                    className={`inline-block h-2 w-2 shrink-0 rounded-full ${segment.dotClassName}`}
                  />
                  <span className="truncate">{segment.label}</span>
                </dt>
                <dd className="font-display text-lg font-bold tracking-tight text-ink-primary tabular-nums">
                  {formatBpsToPercent(segment.bps)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
