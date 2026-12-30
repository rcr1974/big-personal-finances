import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import type { XRayHolding } from "@/shared/contracts/xray.contract";
import { formatBpsToPercent } from "@/shared/formatters";
import { XRayOriginBadge } from "@/ui/components/domain/historical/xray/editor/XRayOriginBadge";
import { computeTopHoldingsTotalBps } from "@/ui/components/domain/historical/xray/xray-formatters";
import { Badge } from "@/ui/components/ui/badge";

const INITIAL_VISIBLE_HOLDINGS = 10;

export interface XRayTopHoldingsTableProps {
  readonly topHoldings: readonly XRayHolding[];
}

export function XRayTopHoldingsTable({
  topHoldings,
}: XRayTopHoldingsTableProps) {
  const [expanded, setExpanded] = useState(false);

  const totalTopHoldingsBps = computeTopHoldingsTotalBps(topHoldings);
  const maxHoldingBps = topHoldings.reduce(
    (highest, item) => (item.weightBps > highest ? item.weightBps : highest),
    0,
  );
  const hasMoreRows = topHoldings.length > INITIAL_VISIBLE_HOLDINGS;
  const visibleHoldings = expanded
    ? topHoldings
    : topHoldings.slice(0, INITIAL_VISIBLE_HOLDINGS);
  const sectionTitle = hasMoreRows
    ? `Posiciones (${topHoldings.length})`
    : "Top 10 posiciones";

  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
          {sectionTitle}
        </h2>
        {topHoldings.length > 0 && (
          <Badge variant="brand" className="tabular-nums">
            {formatBpsToPercent(totalTopHoldingsBps)} del total
          </Badge>
        )}
      </div>

      {topHoldings.length === 0 ? (
        <p className="rounded-control border border-border bg-surface-subtle/50 px-4 py-6 text-[13px] leading-relaxed text-ink-secondary">
          Sin Top 10 de posiciones publicado por Yahoo Finance para este
          instrumento. Es habitual en fondos UCITS europeos o instrumentos sin
          desglose de cartera reportado por el proveedor.
        </p>
      ) : (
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
                  <th
                    scope="col"
                    className="pb-2.5 pl-3 text-right font-semibold"
                  >
                    Peso
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleHoldings.map((holding, index) => {
                  const barWidthPercent =
                    maxHoldingBps > 0
                      ? Math.max(8, (holding.weightBps / maxHoldingBps) * 100)
                      : 0;
                  return (
                    <tr
                      key={`${holding.symbol ?? "no-symbol"}-${holding.name}-${index}`}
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
                            className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-subtle sm:block"
                          >
                            <div
                              className="h-full rounded-full bg-action"
                              style={{ width: `${barWidthPercent}%` }}
                            />
                          </div>
                          <span className="min-w-[52px] font-semibold text-ink-primary tabular-nums">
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

          {hasMoreRows && (
            <div className="flex justify-end border-t border-border/70 pt-3">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-brand transition-colors hover:text-brand-hover"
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
            </div>
          )}
        </div>
      )}
    </section>
  );
}
