import type { XRayOverlapMode } from "@/shared/contracts/enums.contract";
import type { XRaySectorWeight } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { buildAggregatedSectorRows } from "@/ui/components/domain/historical/xray/xray-overlap.helpers";
import { cn } from "@/ui/lib/utils";

export interface XRayAggregatedSectorsCardProps {
  readonly aggregatedSectors: readonly XRaySectorWeight[];
  readonly mode: XRayOverlapMode;
}

export function XRayAggregatedSectorsCard({
  aggregatedSectors,
  mode,
}: XRayAggregatedSectorsCardProps) {
  const rows = buildAggregatedSectorRows(aggregatedSectors);
  const totalBps = aggregatedSectors.reduce(
    (acc, item) => acc + item.weightBps,
    0,
  );
  const maxBps = rows.reduce(
    (highest, item) => (item.weightBps > highest ? item.weightBps : highest),
    0,
  );

  return (
    <section className="flex flex-col justify-between rounded-card border border-border bg-surface p-6 shadow-card">
      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
            Exposición sectorial agregada
          </h2>
          {totalBps > 0 && (
            <span className="text-xs font-medium text-ink-muted tabular-nums">
              {formatBpsToPercent(totalBps)}
            </span>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] leading-relaxed text-ink-secondary">
            Sin pesos sectoriales disponibles en Yahoo Finance para los
            instrumentos cubiertos.
          </p>
        ) : (
          <ul className="space-y-3.5" aria-label="Exposición sectorial agregada">
            {rows.map((row) => {
              const barPercent =
                maxBps > 0 ? Math.max(8, (row.weightBps / maxBps) * 100) : 0;
              return (
                <li
                  key={row.key}
                  className="grid grid-cols-[minmax(120px,156px)_1fr_56px] items-center gap-3 text-[13px]"
                >
                  <span className="truncate font-medium text-ink-primary">
                    {row.label}
                  </span>
                  <div
                    aria-hidden="true"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-surface-subtle"
                  >
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-150",
                        row.isOther ? "bg-border-strong" : "bg-action",
                      )}
                      style={{ width: `${barPercent}%` }}
                    />
                  </div>
                  <span className="text-right font-semibold text-ink-primary tabular-nums">
                    {formatBpsToPercent(row.weightBps)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {rows.length > 0 && (
        <p className="mt-5 border-t border-border/70 pt-3 text-xs text-ink-muted">
          {mode === "portfolio_weighted"
            ? "Ponderado según el peso actual de cada vehículo cubierto en cartera."
            : "Ponderación equitativa entre los instrumentos cubiertos."}
        </p>
      )}
    </section>
  );
}
