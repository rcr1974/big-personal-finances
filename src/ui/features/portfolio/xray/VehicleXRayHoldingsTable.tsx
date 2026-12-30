import { ArrowDown, ArrowUp, Info } from "lucide-react";
import { useState } from "react";
import type { XRayHolding } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters/percent";
import { XRayOriginBadge } from "@/ui/components/domain/historical/xray/editor/XRayOriginBadge";
import { Button } from "@/ui/components/ui/button";

const INITIAL_VISIBLE_HOLDINGS = 10;

export interface VehicleXRayHoldingsTableProps {
  readonly topHoldings: readonly XRayHolding[];
  readonly isArchived: boolean;
  readonly onOpenEditor: () => void;
}

export function VehicleXRayHoldingsTable({
  topHoldings,
  isArchived,
  onOpenEditor,
}: VehicleXRayHoldingsTableProps) {
  const [expanded, setExpanded] = useState(false);

  if (topHoldings.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-surface-subtle/40 px-4 py-4">
        <p className="text-[13px] text-ink-secondary">
          Sin posiciones individuales registradas todavía.
        </p>
        {!isArchived && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenEditor}
          >
            Añadir posiciones
          </Button>
        )}
      </div>
    );
  }

  const hasOverflowRows = topHoldings.length > INITIAL_VISIBLE_HOLDINGS;
  const visibleHoldings = expanded
    ? topHoldings
    : topHoldings.slice(0, INITIAL_VISIBLE_HOLDINGS);
  const maxWeightBps = topHoldings.reduce(
    (highest, item) => (item.weightBps > highest ? item.weightBps : highest),
    0,
  );

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
              <th scope="col" className="pb-2.5 pr-3 font-semibold">
                Posición
              </th>
              <th scope="col" className="pb-2.5 px-3 font-semibold">
                Ticker
              </th>
              <th scope="col" className="pb-2.5 px-3 font-semibold">
                Origen
              </th>
              <th scope="col" className="pb-2.5 pl-3 text-right font-semibold">
                Peso
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visibleHoldings.map((holding, index) => {
              const barWidthPercent =
                maxWeightBps > 0
                  ? Math.max(8, (holding.weightBps / maxWeightBps) * 100)
                  : 0;
              return (
                <tr
                  key={`${holding.symbol ?? "no-sym"}-${holding.name}-${index}`}
                  className="transition-colors hover:bg-surface-hover/50"
                >
                  <td className="py-2.5 pr-3 font-medium text-ink-primary">
                    {holding.name}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs text-ink-muted">
                    {holding.symbol ?? "—"}
                  </td>
                  <td className="py-2.5 px-3">
                    <XRayOriginBadge source={holding.source} />
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <div className="inline-flex items-center justify-end gap-3">
                      <div
                        aria-hidden="true"
                        className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-surface-subtle sm:block"
                      >
                        <div
                          className="h-full rounded-full bg-action"
                          style={{ width: `${barWidthPercent}%` }}
                        />
                      </div>
                      <span className="min-w-[54px] font-semibold text-ink-primary tabular-nums">
                        {formatBpsToPercent(holding.weightBps)}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-ink-muted">
        <p className="inline-flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>
            Las posiciones manuales se conservan automáticamente al actualizar
            desde Yahoo Finance.
          </span>
        </p>

        {hasOverflowRows && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1 font-medium text-brand transition-colors hover:text-brand-hover"
          >
            {expanded ? (
              <>
                <span>Mostrar menos</span>
                <ArrowUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>Ver las {topHoldings.length} posiciones</span>
                <ArrowDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
